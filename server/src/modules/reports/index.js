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
}
