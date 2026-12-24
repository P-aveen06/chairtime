import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readTime, readWholeNumber } from "../../shared/validation.js";
import { minutesToTime, timeToMinutes } from "../../shared/times.js";

const STATUS_CHANGES = {
    booked: ["arrived", "no-show"],
    arrived: ["done", "booked"],
    done: ["arrived"],
    "no-show": ["booked"],
    cancelled: [],
};

export const tables = `
    CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY,
        clientId INTEGER NOT NULL REFERENCES clients(id),
        staffId INTEGER NOT NULL REFERENCES staff(id),
        serviceId INTEGER NOT NULL REFERENCES services(id),
        date TEXT NOT NULL,
        start TEXT NOT NULL,
        end TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'booked'
    )
`;

export function routes(api, db) {
    api.get("/bookings", (request, response) => {
        const date = readDate({ date: request.query.date }, "date");
        const staffId = request.query.staffId === undefined
            ? null
            : readWholeNumber({ staffId: Number(request.query.staffId) }, "staffId", { min: 1 });
        const rows = db.prepare(`
            SELECT b.id, b.clientId, b.staffId, b.serviceId, b.date, b.start, b.end, b.status,
                c.name AS clientName, s.name AS staffName, v.name AS serviceName
            FROM bookings b
            JOIN clients c ON c.id = b.clientId
            JOIN staff s ON s.id = b.staffId
            JOIN services v ON v.id = b.serviceId
            WHERE b.date = ? AND (? IS NULL OR b.staffId = ?)
            ORDER BY b.start, s.name
        `).all(date, staffId, staffId);
        response.json(rows);
    });

    api.get("/bookings/:id", (request, response) => {
        const id = readId(request.params, "id");
        const booking = bookingById(db, id);
        if (!booking) throw notFound("Booking not found");
        response.json(booking);
    });

    api.post("/bookings/:id/status", (request, response) => {
        const id = readId(request.params, "id");
        const status = readChoice(request.body, "status", Object.keys(STATUS_CHANGES));
        const booking = db.prepare("SELECT status FROM bookings WHERE id = ?").get(id);
        if (!booking) throw notFound("Booking not found");
        if (!STATUS_CHANGES[booking.status].includes(status)) throw conflict("Status change not allowed");
        db.prepare("UPDATE bookings SET status = ? WHERE id = ?").run(status, id);
        response.json(bookingById(db, id));
    });

    api.post("/bookings/:id/cancel", (request, response) => {
        const id = readId(request.params, "id");
        const booking = db.prepare("SELECT id, status FROM bookings WHERE id = ?").get(id);
        if (!booking) throw notFound("Booking not found");
        if (booking.status === "cancelled") throw conflict("Booking is already cancelled");
        db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
        response.json({ ...booking, status: "cancelled" });
    });

    api.post("/bookings/:id/move", (request, response) => {
        const id = readId(request.params, "id");
        const booking = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
        if (!booking) throw notFound("Booking not found");
        if (booking.status !== "booked") throw conflict("Only a booked visit can be moved");

        const date = readDate(request.body, "date");
        const start = readTime(request.body, "start");
        const staffId = request.body?.staffId === undefined
            ? booking.staffId
            : readWholeNumber(request.body, "staffId", { min: 1 });
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        const end = checkedEnd(start, timeToMinutes(booking.end) - timeToMinutes(booking.start));
        ensureNotBooked(db, staffId, date, start, end, id);
        db.prepare("UPDATE bookings SET staffId = ?, date = ?, start = ?, end = ? WHERE id = ?")
            .run(staffId, date, start, end, id);
        response.json(bookingById(db, id));
    });

    api.post("/bookings", (request, response) => {
        const clientId = readWholeNumber(request.body, "clientId", { min: 1 });
        const staffId = readWholeNumber(request.body, "staffId", { min: 1 });
        const serviceId = readWholeNumber(request.body, "serviceId", { min: 1 });
        const date = readDate(request.body, "date");
        const start = readTime(request.body, "start");

        if (!db.prepare("SELECT id FROM clients WHERE id = ?").get(clientId)) {
            throw notFound("Client not found");
        }
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        const service = db.prepare("SELECT id, minutes FROM services WHERE id = ?").get(serviceId);
        if (!service) {
            throw notFound("Service not found");
        }

        const end = checkedEnd(start, service.minutes);
        ensureNotBooked(db, staffId, date, start, end);

        const result = db.prepare(`
            INSERT INTO bookings (clientId, staffId, serviceId, date, start, end)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(clientId, staffId, serviceId, date, start, end);
        const booking = bookingById(db, Number(result.lastInsertRowid));
        response.status(201).json(booking);
    });
}

function bookingById(db, id) {
    const booking = db.prepare(`
        SELECT b.id, b.clientId, b.staffId, b.serviceId, b.date, b.start, b.end, b.status,
            c.name AS clientName, c.phone AS clientPhone,
            s.name AS staffName, v.name AS serviceName, v.priceCents,
            EXISTS (SELECT 1 FROM payments p WHERE p.bookingId = b.id) AS paid
        FROM bookings b
        JOIN clients c ON c.id = b.clientId
        JOIN staff s ON s.id = b.staffId
        JOIN services v ON v.id = b.serviceId
        WHERE b.id = ?
    `).get(id);
    return booking ? { ...booking, paid: Boolean(booking.paid) } : undefined;
}

function checkedEnd(start, duration) {
    const endMinutes = timeToMinutes(start) + duration;
    if (endMinutes > 24 * 60) throw badRequest("The booking must end on the same day");
    return minutesToTime(endMinutes);
}

function ensureNotBooked(db, staffId, date, start, end, exceptId = null) {
    const overlap = db.prepare(`
        SELECT id FROM bookings
        WHERE staffId = ? AND date = ? AND status != 'cancelled' AND id != COALESCE(?, -1)
            AND start < ? AND end > ?
    `).get(staffId, date, exceptId, end, start);
    if (overlap) throw conflict("This time is already booked");
}

