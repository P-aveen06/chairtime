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
