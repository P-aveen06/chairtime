import { badRequest } from "../../shared/errors.js";
import { readDate } from "../../shared/validation.js";

export function routes(api, db) {
    api.get("/reports/services", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) throw badRequest("from must not be after to");

        const rows = db.prepare(`
            SELECT s.id AS serviceId, s.name, COUNT(*) AS count,
                   SUM(p.priceCents) AS priceCents
            FROM bookings b
            JOIN payments p ON p.bookingId = b.id
            JOIN services s ON s.id = b.serviceId
            WHERE b.date >= ? AND b.date <= ?
            GROUP BY s.id, s.name
            ORDER BY s.priceCents DESC, s.name
        `).all(from, to);
        response.json(rows.map((row) => ({ ...row })));
    });

    api.get("/reports/staff", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) throw badRequest("from must not be after to");

        const rows = db.prepare(`
            SELECT s.id AS staffId, s.name,
                   SUM(CASE WHEN b.status != 'cancelled' THEN 1 ELSE 0 END) AS bookedCount,
                   SUM(CASE WHEN b.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelledCount,
                   SUM(CASE WHEN b.status != 'cancelled' THEN sv.minutes ELSE 0 END) AS bookedMinutes
            FROM bookings b
            JOIN staff s ON s.id = b.staffId
            JOIN services sv ON sv.id = b.serviceId
            WHERE b.date >= ? AND b.date <= ?
            GROUP BY s.id, s.name
            ORDER BY bookedMinutes DESC, s.name
        `).all(from, to);
        response.json(rows.map((row) => ({ ...row })));
    });
}
