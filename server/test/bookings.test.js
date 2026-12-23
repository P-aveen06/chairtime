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
        clientName: "Ari Vale", staffName: "Luz North", serviceName: "Layer Trim",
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
