import { conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY,
        bookingId INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
        method TEXT NOT NULL,
        priceCents INTEGER NOT NULL,
        tipCents INTEGER NOT NULL,
        totalCents INTEGER NOT NULL
    )
`;

export function routes(api, db) {
    api.get("/payments", (request, response) => {
        const date = readDate(request.query, "date");
        const payments = db.prepare(`
            SELECT p.bookingId, c.name AS clientName, s.name AS serviceName,
                   b.start AS start, p.method, p.totalCents
            FROM payments p
            JOIN bookings b ON b.id = p.bookingId
            JOIN clients c ON c.id = b.clientId
            JOIN services s ON s.id = b.serviceId
            WHERE b.date = ?
            ORDER BY b.start, b.id
        `).all(date).map((payment) => ({ ...payment }));
        const cashCents = payments.filter((payment) => payment.method === "cash")
            .reduce((total, payment) => total + payment.totalCents, 0);
        const cardCents = payments.filter((payment) => payment.method === "card")
            .reduce((total, payment) => total + payment.totalCents, 0);
        const tipCents = db.prepare(`
            SELECT COALESCE(SUM(p.tipCents), 0) AS total
            FROM payments p JOIN bookings b ON b.id = p.bookingId
            WHERE b.date = ?
        `).get(date).total;
        response.json({
            date, count: payments.length, cashCents, cardCents, tipCents,
            totalCents: cashCents + cardCents, payments,
        });
    });

    api.post("/bookings/:id/payment", (request, response) => {
        const bookingId = readId(request.params, "id");
        const method = readChoice(request.body, "method", ["cash", "card"]);
        const tipCents = readWholeNumber(request.body, "tipCents", { min: 0, optional: true }) ?? 0;
        const booking = db.prepare(`
            SELECT b.id, b.status, s.priceCents
            FROM bookings b JOIN services s ON s.id = b.serviceId
            WHERE b.id = ?
        `).get(bookingId);
        if (!booking) throw notFound("Booking not found");
        if (booking.status === "cancelled") throw conflict("A cancelled booking can't be paid");
        if (db.prepare("SELECT id FROM payments WHERE bookingId = ?").get(bookingId)) {
            throw conflict("Booking is already paid");
        }
        const priceCents = booking.priceCents;
        const totalCents = priceCents + tipCents;
        const result = db.prepare(`
            INSERT INTO payments (bookingId, method, priceCents, tipCents, totalCents)
            VALUES (?, ?, ?, ?, ?)
        `).run(bookingId, method, priceCents, tipCents, totalCents);
        response.status(201).json({
            id: Number(result.lastInsertRowid), bookingId, method, priceCents, tipCents, totalCents,
        });
    });

    api.get("/bookings/:id/payment", (request, response) => {
        const bookingId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM bookings WHERE id = ?").get(bookingId)) {
            throw notFound("Booking not found");
        }
        const payment = db.prepare(`
            SELECT id, bookingId, method, priceCents, tipCents, totalCents
            FROM payments WHERE bookingId = ?
        `).get(bookingId);
        if (!payment) throw notFound("Not paid yet");
        response.json({ ...payment });
    });
}
