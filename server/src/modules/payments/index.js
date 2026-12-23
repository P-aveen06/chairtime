import { conflict, notFound } from "../../shared/errors.js";
import { readChoice, readId, readWholeNumber } from "../../shared/validation.js";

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
