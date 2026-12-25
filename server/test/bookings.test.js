import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function setup(t) {
    const request = await startApp(t);
    const client = (await request("POST", "/api/clients", { name: "Ari Vale", phone: "555-2201" })).body;
    const staff = (await request("POST", "/api/staff", { name: "Luz North", title: "Stylist" })).body;
    const service = (await request("POST", "/api/services", { name: "Layer Trim", minutes: 45, priceCents: 1200 })).body;
    return { request, client, staff, service };
}

function bodyFor({ client, staff, service }, overrides = {}) {
    return { clientId: client.id, staffId: staff.id, serviceId: service.id, date: "2027-01-04", start: "10:00", ...overrides };
}

test("creates a booking with computed end and related names", async (t) => {
    const { request, client, staff, service } = await setup(t);
    const result = await request("POST", "/api/bookings", bodyFor({ client, staff, service }));
    assert.equal(result.status, 201);
    assert.deepEqual(result.body, {
        id: 1, clientId: client.id, staffId: staff.id, serviceId: service.id,
        date: "2027-01-04", start: "10:00", end: "10:45", status: "booked",
        clientName: "Ari Vale", clientPhone: "555-2201", staffName: "Luz North", serviceName: "Layer Trim",
        priceCents: 1200, paid: false,
    });
    assert.equal(typeof result.body.id, "number");
});

test("rejects overlapping same-staff bookings but permits adjacent, other dates and staff", async (t) => {
    const { request, client, staff, service } = await setup(t);
    const otherClient = (await request("POST", "/api/clients", { name: "Tomas West", phone: "555-2202" })).body;
    const otherStaff = (await request("POST", "/api/staff", { name: "Noor Lake", title: "Stylist" })).body;
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).status, 201);
    const rejected = await request("POST", "/api/bookings", bodyFor({ client: otherClient, staff, service }, { start: "10:30" }));
    assert.deepEqual(rejected, { status: 409, body: { error: "This time is already booked" } });
    for (const overrides of [{ start: "10:45" }, { date: "2027-01-05", start: "10:30" }, { staffId: otherStaff.id, start: "10:00" }]) {
        assert.equal((await request("POST", "/api/bookings", bodyFor({ client: otherClient, staff, service }, overrides))).status, 201);
    }
});

test("validates end boundary, date and start", async (t) => {
    const { request, client, staff, service } = await setup(t);
    assert.deepEqual(await request("POST", "/api/bookings", bodyFor({ client, staff, service }, { start: "23:30" })), {
        status: 400, body: { error: "The booking must end on the same day" },
    });
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }, { start: "23:00" })).then((r) => r.status)), 201);
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }, { start: "24:00" }))).body.error, "start must be a 24 hour time like 09:00");
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }, { date: "2027-02-29" }))).status, 400);
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }, { start: "09:00" }))).status, 201);
});

test("lists bookings by date and staff in start and staff-name order", async (t) => {
    const { request, client, staff, service } = await setup(t);
    const otherStaff = (await request("POST", "/api/staff", { name: "Abe North", title: "Stylist" })).body;
    const makeBooking = (target, start) => request("POST", "/api/bookings", bodyFor({ client, staff: target, service }, { start }));
    assert.deepEqual((await request("GET", "/api/bookings?date=2027-01-04")).body, []);
    await makeBooking(staff, "11:00");
    await makeBooking(staff, "09:15");
    await makeBooking(otherStaff, "11:00");
    const result = await request("GET", "/api/bookings?date=2027-01-04");
    assert.deepEqual(result.body.map(({ start, staffName }) => ({ start, staffName })), [
        { start: "09:15", staffName: "Luz North" },
        { start: "11:00", staffName: "Abe North" },
        { start: "11:00", staffName: "Luz North" },
    ]);
    assert.deepEqual(Object.keys(result.body[0]).sort(), ["id", "clientId", "staffId", "serviceId", "date", "start", "end", "status", "clientName", "staffName", "serviceName"].sort());
    assert.equal((await request("GET", `/api/bookings?date=2027-01-04&staffId=${staff.id}`)).body.length, 2);
    assert.equal((await request("GET", "/api/bookings?date=2027-01-05")).body.length, 0);
});

test("validates the date and supports retrieving and cancelling bookings", async (t) => {
    const { request, client, staff, service } = await setup(t);
    for (const path of ["/api/bookings", "/api/bookings?date=", "/api/bookings?date=2027-02-30"]) {
        assert.equal((await request("GET", path)).status, 400);
    }
    assert.deepEqual(await request("GET", "/api/bookings/999999"), { status: 404, body: { error: "Booking not found" } });
    assert.deepEqual(await request("POST", "/api/bookings/999999/cancel"), { status: 404, body: { error: "Booking not found" } });
    const created = await request("POST", "/api/bookings", bodyFor({ client, staff, service }));
    assert.deepEqual((await request("GET", `/api/bookings/${created.body.id}`)).body, created.body);
    assert.equal((await request("POST", `/api/bookings/${created.body.id}/cancel`)).body.status, "cancelled");
    assert.equal((await request("GET", "/api/bookings?date=2027-01-04")).body[0].status, "cancelled");
    assert.deepEqual(await request("POST", `/api/bookings/${created.body.id}/cancel`), { status: 409, body: { error: "Booking is already cancelled" } });
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).status, 201);
});

test("status changes return whole bookings and enforce every transition", async (t) => {
    const { request, client, staff, service } = await setup(t);
    const transitions = [
        [[], "arrived"], [[], "no-show"], [["arrived"], "done"],
        [["arrived"], "booked"], [["arrived", "done"], "arrived"], [["no-show"], "booked"],
    ];
    for (const [setupStatuses, next] of transitions) {
        const booking = (await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).body;
        for (const status of setupStatuses) {
            assert.equal((await request("POST", `/api/bookings/${booking.id}/status`, { status })).status, 200);
        }
        const changed = await request("POST", `/api/bookings/${booking.id}/status`, { status: next });
        assert.equal(changed.status, 200);
        assert.equal(changed.body.status, next);
        assert.equal(changed.body.clientPhone, client.phone);
        assert.equal(changed.body.priceCents, service.priceCents);
        assert.equal(changed.body.paid, false);
        assert.deepEqual((await request("GET", `/api/bookings/${booking.id}`)).body, changed.body);
        await request("POST", `/api/bookings/${booking.id}/cancel`);
    }
    const attempts = [
        [[], "done"], [["arrived"], "no-show"], [["arrived", "done"], "booked"],
        [["no-show"], "done"], [null, "booked"],
    ];
    for (const [setupStatuses, invalid] of attempts) {
        const booking = (await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).body;
        if (setupStatuses === null) await request("POST", `/api/bookings/${booking.id}/cancel`);
        else for (const status of setupStatuses) await request("POST", `/api/bookings/${booking.id}/status`, { status });
        assert.deepEqual(await request("POST", `/api/bookings/${booking.id}/status`, { status: invalid }), {
            status: 409, body: { error: "Status change not allowed" },
        });
        await request("POST", `/api/bookings/${booking.id}/cancel`);
    }
    assert.equal((await request("POST", "/api/bookings/999999/status", { status: "late" })).status, 400);
    assert.deepEqual(await request("POST", "/api/bookings/999999/status", { status: "booked" }), {
        status: 404, body: { error: "Booking not found" },
    });
    assert.equal(request.db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'bookings'").get().count, 1);
});

test("individual bookings report payment state and no-show retains its time until cancelled", async (t) => {
    const { request, client, staff, service } = await setup(t);
    const created = await request("POST", "/api/bookings", bodyFor({ client, staff, service }));
    const id = created.body.id;
    for (const response of [created, await request("GET", `/api/bookings/${id}`)]) {
        assert.equal(response.body.clientPhone, client.phone);
        assert.equal(response.body.priceCents, service.priceCents);
        assert.equal(response.body.paid, false);
    }
    await request("POST", `/api/bookings/${id}/payment`, { method: "cash" });
    assert.equal((await request("GET", `/api/bookings/${id}`)).body.paid, true);
    assert.equal((await request("POST", `/api/bookings/${id}/status`, { status: "arrived" })).body.paid, true);
    await request("POST", `/api/bookings/${id}/status`, { status: "no-show" });
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).status, 409);
    const cancelled = await request("POST", `/api/bookings/${id}/cancel`);
    assert.equal(cancelled.status, 200);
    assert.equal((await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).status, 201);
});

test("missing related records return 404 without saving a booking", async (t) => {
    const { request, client, staff, service } = await setup(t);
    for (const [overrides, message] of [
        [{ clientId: 99 }, "Client not found"],
        [{ staffId: 99 }, "Staff member not found"],
        [{ serviceId: 99 }, "Service not found"],
    ]) {
        const result = await request("POST", "/api/bookings", bodyFor({ client, staff, service }, overrides));
        assert.deepEqual(result, { status: 404, body: { error: message } });
        assert.equal(request.db.prepare("SELECT COUNT(*) AS count FROM bookings").get().count, 0);
    }
});

test("shared time conversions and moving bookings preserve duration and details", async (t) => {
    const { request, client, staff, service } = await setup(t);
    const { timeToMinutes, minutesToTime } = await import("../src/shared/times.js");
    assert.equal(timeToMinutes("09:15"), 555);
    assert.equal(minutesToTime(555), "09:15");
    assert.equal(minutesToTime(1440), "24:00");
    const created = await request("POST", "/api/bookings", bodyFor({ client, staff, service }));
    const moved = await request("POST", `/api/bookings/${created.body.id}/move`, { date: "2027-01-05", start: "10:15" });
    assert.equal(moved.status, 200);
    assert.deepEqual({ ...moved.body, date: undefined, start: undefined, end: undefined },
        { ...created.body, date: undefined, start: undefined, end: undefined });
    assert.deepEqual([moved.body.date, moved.body.start, moved.body.end], ["2027-01-05", "10:15", "11:00"]);
    const otherStaff = (await request("POST", "/api/staff", { name: "Tess Vale", title: "Stylist" })).body;
    const reassigned = await request("POST", `/api/bookings/${created.body.id}/move`, { date: "2027-01-05", start: "11:00", staffId: otherStaff.id });
    assert.equal(reassigned.body.staffId, otherStaff.id);
    assert.equal(reassigned.body.staffName, otherStaff.name);
});

test("move conflict and same-day checks match booking creation", async (t) => {
    const { request, client, staff, service } = await setup(t);
    const booking = (await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).body;
    const blocker = await request("POST", "/api/bookings", bodyFor({ client, staff, service }, { start: "11:00" }));
    assert.equal(blocker.status, 201);
    assert.deepEqual(await request("POST", `/api/bookings/${booking.id}/move`, { date: "2027-01-04", start: "11:00" }),
        { status: 409, body: { error: "This time is already booked" } });
    assert.equal((await request("GET", `/api/bookings/${booking.id}`)).body.start, "10:00");
    for (const [method, path, body] of [
        ["POST", `/api/bookings/${booking.id}/move`, { date: "2027-01-04", start: "23:30" }],
        ["POST", "/api/bookings", bodyFor({ client, staff, service }, { start: "23:30" })],
    ]) assert.deepEqual(await request(method, path, body), { status: 400, body: { error: "The booking must end on the same day" } });
});

test("move validation order and status restrictions", async (t) => {
    const { request, client, staff, service } = await setup(t);
    assert.deepEqual(await request("POST", "/api/bookings/999999/move", {}), { status: 404, body: { error: "Booking not found" } });
    const booking = (await request("POST", "/api/bookings", bodyFor({ client, staff, service }))).body;
    for (const body of [{}, { date: "", start: "" }, { date: "2027-01-05" }]) {
        assert.equal((await request("POST", `/api/bookings/${booking.id}/move`, body)).status, 400);
    }
    assert.deepEqual(await request("POST", `/api/bookings/${booking.id}/move`, { date: "2027-01-05", start: "23:30", staffId: 999 }),
        { status: 404, body: { error: "Staff member not found" } });
    assert.equal((await request("POST", `/api/bookings/${booking.id}/cancel`)).status, 200);
    assert.deepEqual(await request("POST", `/api/bookings/${booking.id}/move`, {}), { status: 409, body: { error: "Only a booked visit can be moved" } });
    const done = (await request("POST", "/api/bookings", bodyFor({ client, staff, service }, { start: "12:00" }))).body;
    await request("POST", `/api/bookings/${done.id}/status`, { status: "arrived" });
    await request("POST", `/api/bookings/${done.id}/status`, { status: "done" });
    assert.deepEqual(await request("POST", `/api/bookings/${done.id}/move`, {}), { status: 409, body: { error: "Only a booked visit can be moved" } });
});

