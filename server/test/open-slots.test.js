import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";
import { calculateOpenSlots } from "../src/modules/open-slots/index.js";

async function setup(t, minutes = 15, end = "10:00") {
    const request = await startApp(t);
    const staff = (await request("POST", "/api/staff", { name: "Mara Vale", title: "Stylist" })).body;
    const service = (await request("POST", "/api/services", { name: "Slot Check", minutes, priceCents: 1000 })).body;
    await request("PUT", `/api/staff/${staff.id}/hours`, { hours: [{ weekday: 1, start: "09:00", end }] });
    return { request, staff, service };
}

function path(staffId, serviceId, date = "2027-01-04") {
    return `/api/staff/${staffId}/open-slots?date=${date}&serviceId=${serviceId}`;
}

test("generates earliest quarter-hour starts only when the full service fits", async (t) => {
    const first = await setup(t);
    assert.deepEqual((await first.request("GET", path(first.staff.id, first.service.id))).body,
        ["09:00", "09:15", "09:30", "09:45"]);
    const longer = await setup(t, 45, "10:30");
    assert.deepEqual((await longer.request("GET", path(longer.staff.id, longer.service.id))).body,
        ["09:00", "09:15", "09:30", "09:45"]);
});

test("bookings suppress overlapping starts and cancelled bookings do not", async (t) => {
    const { request, staff, service } = await setup(t, 45, "10:30");
    const client = (await request("POST", "/api/clients", { name: "Ari Vale", phone: "555-2201" })).body;
    const booking = await request("POST", "/api/bookings", {
        clientId: client.id, staffId: staff.id, serviceId: service.id, date: "2027-01-04", start: "09:00",
    });
    assert.deepEqual((await request("GET", path(staff.id, service.id))).body, ["09:45"]);
    await request("POST", `/api/bookings/${booking.body.id}/cancel`);
    assert.deepEqual((await request("GET", path(staff.id, service.id))).body,
        ["09:00", "09:15", "09:30", "09:45"]);
});

test("days off and weekdays without hours have no slots", async (t) => {
    const { request, staff, service } = await setup(t);
    assert.deepEqual((await request("GET", path(staff.id, service.id, "2027-01-05"))).body, []);
    assert.deepEqual((await request("POST", `/api/staff/${staff.id}/days-off`, { date: "2027-01-04" })).status, 201);
    assert.deepEqual((await request("GET", path(staff.id, service.id))).body, []);
});

test("reports missing records and invalid dates", async (t) => {
    const { request, staff, service } = await setup(t);
    assert.deepEqual(await request("GET", path(999999, service.id)), { status: 404, body: { error: "Staff member not found" } });
    assert.deepEqual(await request("GET", path(staff.id, 999999)), { status: 404, body: { error: "Service not found" } });
    const invalid = await request("GET", path(staff.id, service.id, "2027-02-30"));
    assert.equal(invalid.status, 400);
    assert.equal(typeof invalid.body.error, "string");
});


test("free-days reports weekly states and ordered ranges", async (t) => {
    const { request, staff, service } = await setup(t, 30);
    const base = `/api/staff/${staff.id}/free-days?serviceId=${service.id}&from=2027-01-04`;
    const week = (await request("GET", base)).body;
    assert.deepEqual(week.map(({ date, state, count }) => ({ date, state, count })), [
        { date: "2027-01-04", state: "open", count: 3 },
        ...[5, 6, 7, 8, 9, 10].map((day) => ({ date: `2027-01-${String(day).padStart(2, "0")}`, state: "closed", count: 0 })),
    ]);
    const month = (await request("GET", `${base}&days=31`)).body;
    assert.equal(month.length, 31);
    assert.deepEqual(month.map((day) => day.date), Array.from({ length: 31 }, (_value, index) =>
        new Date(Date.UTC(2027, 0, 4 + index)).toISOString().slice(0, 10)));
    assert.deepEqual(await request("GET", `${base}&days=32`), { status: 400, body: { error: "days must be at most 31" } });
});

test("free-days distinguishes fully booked, day off and missing hours", async (t) => {
    const { request, staff, service } = await setup(t, 30);
    for (const [name, phone, start] of [["Ari Vale", "555-2301", "09:00"], ["Bea Vale", "555-2302", "09:30"]]) {
        const client = (await request("POST", "/api/clients", { name, phone })).body;
        await request("POST", "/api/bookings", { clientId: client.id, staffId: staff.id, serviceId: service.id, date: "2027-01-04", start });
    }
    const base = `/api/staff/${staff.id}/free-days?serviceId=${service.id}&from=`;
    assert.deepEqual((await request("GET", `${base}2027-01-04&days=1`)).body, [{ date: "2027-01-04", state: "full", count: 0 }]);
    assert.deepEqual((await request("GET", path(staff.id, service.id))).body, []);
    const firstClient = (await request("GET", "/api/clients")).body.find(({ name }) => name === "Ari Vale");
    const firstBooking = (await request("GET", "/api/bookings?date=2027-01-04")).body.find(({ clientId }) => clientId === firstClient.id);
    assert.deepEqual((await request("GET", `${path(staff.id, service.id)}&movingId=${firstBooking.id}`)).body, ["09:00"]);
    await request("POST", `/api/staff/${staff.id}/days-off`, { date: "2027-01-04" });
    assert.deepEqual((await request("GET", `${base}2027-01-04&days=1`)).body, [{ date: "2027-01-04", state: "closed", count: 0 }]);
    assert.deepEqual((await request("GET", `${base}2027-01-05&days=1`)).body, [{ date: "2027-01-05", state: "closed", count: 0 }]);
});

test("free-days validates fields with shared-reader messages", async (t) => {
    const { request, staff, service } = await setup(t);
    const base = `/api/staff/${staff.id}/free-days?serviceId=${service.id}`;
    assert.deepEqual(await request("GET", base), { status: 400, body: { error: "from is required" } });
    assert.deepEqual(await request("GET", `${base}&from=2027-02-30`), { status: 400, body: { error: "from must be a real date like 2027-01-31" } });
    assert.deepEqual(await request("GET", `/api/staff/${staff.id}/free-days?serviceId=0&from=2027-01-04`), { status: 400, body: { error: "serviceId must be at least 1" } });
    assert.deepEqual(await request("GET", `${base}&from=2027-01-04&days=0`), { status: 400, body: { error: "days must be at least 1" } });
    assert.deepEqual(await request("GET", `${base}&from=2027-01-04&days=1.5`), { status: 400, body: { error: "days must be a whole number" } });
    assert.deepEqual(await request("GET", `/api/staff/999999/free-days?serviceId=${service.id}&from=2027-01-04`), { status: 404, body: { error: "Staff member not found" } });
    assert.deepEqual(await request("GET", `/api/staff/${staff.id}/free-days?serviceId=999999&from=2027-01-04`), { status: 404, body: { error: "Service not found" } });
});

test("the shared slot helper returns null only for closed days", async (t) => {
    const { request, staff, service } = await setup(t, 30);
    assert.deepEqual(calculateOpenSlots(request.db, staff.id, "2027-01-04", service.minutes), ["09:00", "09:15", "09:30"]);
    assert.equal(calculateOpenSlots(request.db, staff.id, "2027-01-05", service.minutes), null);
});

test("free-days date stepping is consecutive UTC across DST transitions", async (t) => {
    const oldTz = process.env.TZ;
    process.env.TZ = "America/New_York";
    t.after(() => { if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz; });
    const { request, staff, service } = await setup(t);
    for (const from of ["2027-03-13", "2027-11-06"]) {
        const dates = (await request("GET", `/api/staff/${staff.id}/free-days?serviceId=${service.id}&from=${from}&days=7`)).body.map((day) => day.date);
        assert.deepEqual(dates, Array.from({ length: 7 }, (_value, index) => new Date(Date.parse(`${from}T00:00:00Z`) + index * 86400000).toISOString().slice(0, 10)));
    }
});

test("open-slots retains its response with and without movingId", async (t) => {
    const { request, staff, service } = await setup(t, 30);
    const client = (await request("POST", "/api/clients", { name: "Ari Vale", phone: "555-2401" })).body;
    const booking = (await request("POST", "/api/bookings", { clientId: client.id, staffId: staff.id, serviceId: service.id, date: "2027-01-04", start: "09:00" })).body;
    assert.deepEqual((await request("GET", path(staff.id, service.id))).body, ["09:30"]);
    assert.deepEqual((await request("GET", `${path(staff.id, service.id)}&movingId=${booking.id}`)).body, ["09:00", "09:15", "09:30"]);
    assert.deepEqual((await request("GET", path(staff.id, service.id))).body, ["09:30"]);
    assert.equal((await request("GET", `${path(staff.id, service.id)}&movingId=1.5`)).status, 400);
});
