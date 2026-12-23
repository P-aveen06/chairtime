import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function setup(t) {
    const request = await startApp(t);
    const client = (await request("POST", "/api/clients", { name: "Mina Client", phone: "555-3417" })).body;
    const staff = (await request("POST", "/api/staff", { name: "Tao Provider", title: "Stylist" })).body;
    const service = (await request("POST", "/api/services", { name: "Payment Sample", minutes: 30, priceCents: 3000 })).body;
    const createBooking = (start = "10:00") => request("POST", "/api/bookings", {
        clientId: client.id, staffId: staff.id, serviceId: service.id, date: "2027-04-12", start,
    });
    return { request, createBooking };
}

test("reports daily payment totals and ordered booking details", async (t) => {
    const { request, createBooking } = await setup(t);
    const lateBooking = (await createBooking("11:00")).body;
    await request("POST", `/api/bookings/${lateBooking.id}/payment`, { method: "cash" });
    const earlyBooking = (await createBooking("09:00")).body;
    await request("POST", `/api/bookings/${earlyBooking.id}/payment`, { method: "card", tipCents: 500 });
    const otherBooking = (await request("POST", "/api/bookings", {
        clientId: 1, staffId: 1, serviceId: 1, date: "2027-04-13", start: "09:00",
    })).body;
    await request("POST", `/api/bookings/${otherBooking.id}/payment`, { method: "card" });

    const report = await request("GET", "/api/payments?date=2027-04-12");
    assert.equal(report.status, 200);
    assert.deepEqual(report.body, {
        date: "2027-04-12", count: 2, cashCents: 3000, cardCents: 3500,
        tipCents: 500, totalCents: 6500,
        payments: [
            { bookingId: earlyBooking.id, clientName: "Mina Client", serviceName: "Payment Sample", start: "09:00", method: "card", totalCents: 3500 },
            { bookingId: lateBooking.id, clientName: "Mina Client", serviceName: "Payment Sample", start: "11:00", method: "cash", totalCents: 3000 },
        ],
    });
});

test("reports zero totals on an empty date and rejects missing or invalid dates", async (t) => {
    const { request } = await setup(t);
    assert.deepEqual(await request("GET", "/api/payments?date=2027-04-12"), {
        status: 200, body: {
            date: "2027-04-12", count: 0, cashCents: 0, cardCents: 0,
            tipCents: 0, totalCents: 0, payments: [],
        },
    });
    for (const path of ["/api/payments", "/api/payments?date=2027-02-30", "/api/payments?date=bad"]) {
        const result = await request("GET", path);
        assert.equal(result.status, 400);
        assert.ok(result.body.error);
    }
});

test("creates cash and card payments with a price snapshot and numeric IDs", async (t) => {
    const { request, createBooking } = await setup(t);
    const booking = (await createBooking()).body;
    const card = await request("POST", `/api/bookings/${booking.id}/payment`, { method: "card", tipCents: 500 });
    assert.equal(card.status, 201);
    assert.deepEqual(card.body, { id: 1, bookingId: booking.id, method: "card", priceCents: 3000, tipCents: 500, totalCents: 3500 });
    assert.equal(typeof card.body.id, "number");
    const second = (await createBooking("11:00")).body;
    const cash = await request("POST", `/api/bookings/${second.id}/payment`, { method: "cash" });
    assert.deepEqual(cash.body, { id: 2, bookingId: second.id, method: "cash", priceCents: 3000, tipCents: 0, totalCents: 3000 });
});

test("validates method and nonnegative tip, accepting zero", async (t) => {
    const { request, createBooking } = await setup(t);
    const booking = (await createBooking()).body;
    assert.deepEqual(await request("POST", `/api/bookings/${booking.id}/payment`, { method: "voucher" }), {
        status: 400, body: { error: "method must be one of cash, card" },
    });
    assert.deepEqual(await request("POST", `/api/bookings/${booking.id}/payment`, { method: "card", tipCents: -1 }), {
        status: 400, body: { error: "tipCents must be at least 0" },
    });
    assert.equal((await request("POST", `/api/bookings/${booking.id}/payment`, { method: "card", tipCents: 0 })).status, 201);
});

test("rejects repeat and cancelled payments and retrieves payment", async (t) => {
    const { request, createBooking } = await setup(t);
    const booking = (await createBooking()).body;
    assert.deepEqual(await request("GET", `/api/bookings/${booking.id}/payment`), { status: 404, body: { error: "Not paid yet" } });
    const payment = await request("POST", `/api/bookings/${booking.id}/payment`, { method: "card" });
    assert.deepEqual(await request("GET", `/api/bookings/${booking.id}/payment`), { status: 200, body: payment.body });
    assert.deepEqual(await request("POST", `/api/bookings/${booking.id}/payment`, { method: "card" }), {
        status: 409, body: { error: "Booking is already paid" },
    });
    const cancelled = (await createBooking("11:00")).body;
    await request("POST", `/api/bookings/${cancelled.id}/cancel`);
    assert.deepEqual(await request("POST", `/api/bookings/${cancelled.id}/payment`, { method: "card" }), {
        status: 409, body: { error: "A cancelled booking can't be paid" },
    });
});

test("reports missing bookings for payment creation and retrieval", async (t) => {
    const { request } = await setup(t);
    for (const [method, body] of [["POST", { method: "card" }], ["GET", undefined]]) {
        assert.deepEqual(await request(method, "/api/bookings/424242/payment", body), {
            status: 404, body: { error: "Booking not found" },
        });
    }
});
