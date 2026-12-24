import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readTime, readWholeNumber } from "../../shared/validation.js";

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

        const startMinutes = timeToMinutes(start);
        const endMinutes = startMinutes + service.minutes;
        if (endMinutes > 24 * 60) {
            throw badRequest("The booking must end on the same day");
        }
        const end = minutesToTime(endMinutes);
        const overlap = db.prepare(`
            SELECT id FROM bookings
            WHERE staffId = ? AND date = ? AND status != 'cancelled' AND start < ? AND end > ?
        `).get(staffId, date, end, start);
        if (overlap) {
            throw conflict("This time is already booked");
        }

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

function timeToMinutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

function minutesToTime(minutes) {
    if (minutes === 24 * 60) {
        return "24:00";
    }
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

