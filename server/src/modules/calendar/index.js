import { readDate } from "../../shared/validation.js";
import { minutesToTime, timeToMinutes } from "../../shared/times.js";

export function routes(api, db) {
    api.get("/calendar/day", (request, response) => {
        const date = readDate(request.query, "date");
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
        const rows = db.prepare(`
            SELECT b.id, b.staffId, b.serviceId, b.start, b.end, b.status,
                c.name AS clientName, v.name AS serviceName, v.priceCents,
                EXISTS (SELECT 1 FROM payments p WHERE p.bookingId = b.id) AS paid
            FROM bookings b
            JOIN clients c ON c.id = b.clientId
            JOIN services v ON v.id = b.serviceId
            WHERE b.date = ? AND b.status != 'cancelled'
            ORDER BY b.start, b.id
        `).all(date);
        const staff = db.prepare(`
            SELECT id, name, title, active FROM staff
            WHERE active = 1 OR id IN (
                SELECT staffId FROM bookings WHERE date = ? AND status != 'cancelled'
            )
            ORDER BY name COLLATE NOCASE, name
        `).all(date).map((person) => {
            const hours = db.prepare(`
                SELECT startTime AS start, endTime AS end FROM working_hours
                WHERE staffId = ? AND weekday = ?
            `).get(person.id, weekday);
            const dayOff = Boolean(db.prepare(
                "SELECT id FROM days_off WHERE staffId = ? AND date = ?",
            ).get(person.id, date));
            const working = Boolean(hours && !dayOff && person.active);
            const visits = rows.filter((visit) => visit.staffId === person.id).map((visit) => ({
                id: visit.id,
                staffId: visit.staffId,
                serviceId: visit.serviceId,
                start: visit.start,
                end: visit.end,
                status: visit.status,
                clientName: visit.clientName,
                serviceName: visit.serviceName,
                priceCents: visit.priceCents,
                paid: Boolean(visit.paid),
            }));
            let gaps = [];
            if (working) {
                let cursor = timeToMinutes(hours.start);
                const close = timeToMinutes(hours.end);
                gaps = [];
                for (const visit of visits) {
                    const visitStart = timeToMinutes(visit.start);
                    const visitEnd = timeToMinutes(visit.end);
                    if (visitEnd <= cursor || visitStart >= close) continue;
                    const boundedStart = Math.max(visitStart, timeToMinutes(hours.start));
                    if (boundedStart - cursor >= 15) {
                        gaps.push({ start: minutesToTime(cursor), end: minutesToTime(boundedStart) });
                    }
                    cursor = Math.max(cursor, Math.min(visitEnd, close));
                }
                if (close - cursor >= 15) gaps.push({ start: minutesToTime(cursor), end: minutesToTime(close) });
            }
            return {
                id: person.id, name: person.name, title: person.title, working,
                dayOff, start: working ? hours.start : null, end: working ? hours.end : null,
                visits, gaps,
            };
        });
        response.json({
            date,
            visitCount: rows.length,
            hereCount: rows.filter((visit) => visit.status === "arrived").length,
            expectedCents: rows.filter((visit) => visit.status !== "no-show")
                .reduce((total, visit) => total + visit.priceCents, 0),
            staff,
        });
    });
}
