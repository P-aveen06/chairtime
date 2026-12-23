import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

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
