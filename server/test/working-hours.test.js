import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function createStaff(request) {
    const response = await request("POST", "/api/staff", { name: "Mara Vale", title: "Stylist" });
    assert.equal(response.status, 201);
    return response.body.id;
}

const normalHours = [{ weekday: 1, start: "09:00", end: "17:00" }];

test("working hours replace schedules and are returned in weekday order", async (t) => {
    const request = await startApp(t);
    const staffId = await createStaff(request);
    assert.deepEqual((await request("GET", `/api/staff/${staffId}/hours`)).body, []);
    const first = [{ weekday: 7, start: "09:00", end: "17:00" }];
    assert.deepEqual((await request("PUT", `/api/staff/${staffId}/hours`, { hours: first })).body, first);
    const replacement = [
        { weekday: 7, start: "10:00", end: "18:00" },
        { weekday: 1, start: "09:00", end: "17:00" },
    ];
    const expected = [replacement[1], replacement[0]];
    assert.deepEqual((await request("PUT", `/api/staff/${staffId}/hours`, { hours: replacement })).body, expected);
    assert.deepEqual((await request("GET", `/api/staff/${staffId}/hours`)).body, expected);
    assert.deepEqual((await request("PUT", `/api/staff/${staffId}/hours`, { hours: [] })).body, []);
});

test("working hours validate weekday bounds, whole numbers, and time format", async (t) => {
    const request = await startApp(t);
    const staffId = await createStaff(request);
    for (const valid of [1, 7]) {
        assert.equal((await request("PUT", `/api/staff/${staffId}/hours`, {
            hours: [{ weekday: valid, start: "09:00", end: "17:00" }],
        })).status, 200);
    }
    for (const [weekday, message] of [[0, "weekday must be at least 1"], [8, "weekday must be at most 7"], [1.5, "weekday must be a whole number"]]) {
        assert.deepEqual(await request("PUT", `/api/staff/${staffId}/hours`, {
            hours: [{ weekday, start: "09:00", end: "17:00" }],
        }), { status: 400, body: { error: message } });
    }
    assert.deepEqual(await request("PUT", `/api/staff/${staffId}/hours`, {
        hours: [{ weekday: 1, start: "9", end: "17:00" }],
    }), { status: 400, body: { error: "start must be a 24 hour time like 09:00" } });
    assert.equal((await request("PUT", `/api/staff/${staffId}/hours`, {
        hours: [{ weekday: 1, start: "00:00", end: "23:59" }],
    })).status, 200);
});

test("days off are validated, listed in date order, and can be deleted", async (t) => {
    const request = await startApp(t);
    const staffId = await createStaff(request);
    const path = `/api/staff/${staffId}/days-off`;
    assert.deepEqual((await request("GET", path)).body, []);
    assert.deepEqual(await request("POST", path, { date: "2027-02-30" }), {
        status: 400, body: { error: "date must be a real date like 2027-01-31" },
    });
    assert.deepEqual(await request("POST", "/api/staff/999999/days-off", { date: "2027-01-04" }), {
        status: 404, body: { error: "Staff member not found" },
    });
    const later = await request("POST", path, { date: "2027-01-11" });
    const earlier = await request("POST", path, { date: "2027-01-04" });
    assert.equal(later.status, 201);
    assert.equal(typeof later.body.id, "number");
    assert.deepEqual(earlier.body, { id: earlier.body.id, date: "2027-01-04" });
    assert.deepEqual(await request("POST", path, { date: "2027-01-04" }), {
        status: 409, body: { error: "Already a day off" },
    });
    assert.deepEqual((await request("GET", path)).body.map(({ date }) => date), ["2027-01-04", "2027-01-11"]);
    assert.equal((await request("DELETE", `${path}/${earlier.body.id}`)).status, 204);
    assert.deepEqual(await request("DELETE", `${path}/${earlier.body.id}`), {
        status: 404, body: { error: "Day off not found" },
    });
});

test("working-day lookup reflects weekday hours and day offs", async (t) => {
    const request = await startApp(t);
    const staffId = await createStaff(request);
    const lookup = `/api/staff/${staffId}/working-day?date=`;
    assert.deepEqual(await request("GET", `${lookup}2027-02-30`), {
        status: 400, body: { error: "date must be a real date like 2027-01-31" },
    });
    assert.deepEqual(await request("GET", "/api/staff/999999/working-day?date=2027-01-04"), {
        status: 404, body: { error: "Staff member not found" },
    });
    assert.deepEqual((await request("GET", `${lookup}2027-01-04`)).body,
        { date: "2027-01-04", working: false, start: null, end: null });
    await request("PUT", `/api/staff/${staffId}/hours`, { hours: normalHours });
    assert.deepEqual((await request("GET", `${lookup}2027-01-04`)).body,
        { date: "2027-01-04", working: true, start: "09:00", end: "17:00" });
    assert.deepEqual((await request("GET", `${lookup}2027-01-05`)).body,
        { date: "2027-01-05", working: false, start: null, end: null });
    const dayOff = await request("POST", `/api/staff/${staffId}/days-off`, { date: "2027-01-04" });
    assert.deepEqual((await request("GET", `${lookup}2027-01-04`)).body,
        { date: "2027-01-04", working: false, start: null, end: null });
    await request("DELETE", `/api/staff/${staffId}/days-off/${dayOff.body.id}`);
    assert.equal((await request("GET", `${lookup}2027-01-04`)).body.working, true);
});

test("working hours reject duplicate weekdays and non-increasing time ranges atomically", async (t) => {
    const request = await startApp(t);
    const staffId = await createStaff(request);
    await request("PUT", `/api/staff/${staffId}/hours`, { hours: normalHours });
    for (const [hours, message] of [
        [[{ weekday: 1, start: "09:00", end: "09:00" }], "end must be after start"],
        [[{ weekday: 1, start: "10:00", end: "09:00" }], "end must be after start"],
        [[{ weekday: 1, start: "09:00", end: "10:00" }, { weekday: 1, start: "11:00", end: "17:00" }], "Use each weekday once"],
    ]) {
        assert.deepEqual(await request("PUT", `/api/staff/${staffId}/hours`, { hours }), {
            status: 400, body: { error: message },
        });
        assert.deepEqual((await request("GET", `/api/staff/${staffId}/hours`)).body, normalHours);
    }
    assert.deepEqual(await request("GET", "/api/staff/999999/hours"), {
        status: 404, body: { error: "Staff member not found" },
    });
    assert.deepEqual(await request("PUT", "/api/staff/999999/hours", { hours: normalHours }), {
        status: 404, body: { error: "Staff member not found" },
    });
});
