import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const date = "2027-01-04";

async function staff(request, name, active = true) {
    const created = await request("POST", "/api/staff", { name, title: "Stylist" });
    assert.equal(created.status, 201);
    if (!active) await request("PATCH", `/api/staff/${created.body.id}`, { active: false });
    return created.body.id;
}

async function setupBooking(request, staffId, start, name = "Rae Calendar") {
    const client = await request("POST", "/api/clients", { name, phone: `555 ${name.replaceAll(" ", "")}` });
    const service = await request("POST", "/api/services", { name: `Calendar Cut ${name}`, minutes: 20, priceCents: 800 });
    const booking = await request("POST", "/api/bookings", {
        clientId: client.body.id, staffId, serviceId: service.body.id, date, start,
    });
    assert.equal(booking.status, 201);
    return { bookingId: booking.body.id, serviceId: service.body.id };
}

async function hours(request, id, start = "09:00", end = "12:00") {
    return request("PUT", `/api/staff/${id}/hours`, { hours: [{ weekday: 1, start, end }] });
}

test("calendar day includes sorted staff, visits, totals, working gaps, and visit states", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/calendar/day"), {
        status: 400, body: { error: "date is required" },
    });
    const nia = await staff(request, "Nia Calendar");
    const owen = await staff(request, "Owen Calendar");
    await hours(request, nia);
    await hours(request, owen);
    const first = await setupBooking(request, nia, "10:00");
    const outside = await setupBooking(request, owen, "13:00", "Rae Outside");
    let result = (await request("GET", `/api/calendar/day?date=${date}`)).body;
    assert.deepEqual([result.visitCount, result.hereCount, result.expectedCents], [2, 0, 1600]);
    assert.deepEqual(result.staff.map(({ name }) => name), ["Nia Calendar", "Owen Calendar"]);
    assert.deepEqual(result.staff[0].gaps, [{ start: "09:00", end: "10:00" }, { start: "10:20", end: "12:00" }]);
    assert.equal(result.staff[0].visits[0].paid, false);
    assert.equal(result.staff[0].visits[0].serviceId, first.serviceId);
    assert.deepEqual(result.staff[1].gaps, [{ start: "09:00", end: "12:00" }]);
    await request("POST", `/api/bookings/${first.bookingId}/payment`, { method: "cash" });
    await request("POST", `/api/bookings/${first.bookingId}/status`, { status: "arrived" });
    result = (await request("GET", `/api/calendar/day?date=${date}`)).body;
    assert.equal(result.hereCount, 1);
    assert.equal(result.staff[0].visits[0].paid, true);
    await request("POST", `/api/bookings/${first.bookingId}/status`, { status: "done" });
    await request("POST", `/api/bookings/${first.bookingId}/status`, { status: "arrived" });
    await request("POST", `/api/bookings/${first.bookingId}/status`, { status: "booked" });
    await request("POST", `/api/bookings/${first.bookingId}/status`, { status: "no-show" });
    result = (await request("GET", `/api/calendar/day?date=${date}`)).body;
    assert.equal(result.expectedCents, 800);
    assert.equal(result.visitCount, 2);
    await request("POST", `/api/bookings/${first.bookingId}/cancel`);
    await request("POST", `/api/bookings/${outside.bookingId}/cancel`);
    assert.equal((await request("GET", `/api/calendar/day?date=${date}`)).body.visitCount, 0);
});

test("calendar handles empty days, days off, short gaps, and inactive staff with visits", async (t) => {
    const request = await startApp(t);
    const away = await staff(request, "Ada Away");
    await hours(request, away);
    await request("POST", `/api/staff/${away}/days-off`, { date });
    const working = await staff(request, "Milo Working");
    await hours(request, working);
    const empty = (await request("GET", `/api/calendar/day?date=${date}`)).body;
    assert.deepEqual([empty.visitCount, empty.hereCount, empty.expectedCents], [0, 0, 0]);
    assert.deepEqual(empty.staff[0], {
        id: away, name: "Ada Away", title: "Stylist", working: false, dayOff: true,
        start: null, end: null, visits: [], gaps: [],
    });
    assert.deepEqual(empty.staff[1].gaps, [{ start: "09:00", end: "12:00" }]);
    const shortStaff = await staff(request, "Short Gap");
    await hours(request, shortStaff, "09:00", "10:50");
    await setupBooking(request, shortStaff, "10:00");
    const hidden = await staff(request, "Zuri Hidden", false);
    await setupBooking(request, hidden, "10:00", "Zuri Calendar");
    const result = (await request("GET", `/api/calendar/day?date=${date}`)).body;
    const short = result.staff.find((person) => person.id === shortStaff);
    assert.deepEqual(short.gaps, [{ start: "09:00", end: "10:00" }, { start: "10:20", end: "10:50" }]);
    const inactive = result.staff.find((person) => person.id === hidden);
    assert.equal(inactive.working, false);
    assert.equal(inactive.visits[0].clientName, "Zuri Calendar");
    assert.equal(result.staff.some((person) => person.name === "Unlisted Staff"), false);
});
