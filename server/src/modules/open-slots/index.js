import { notFound } from "../../shared/errors.js";
import { readDate, readId, readWholeNumber } from "../../shared/validation.js";
import { minutesToTime, timeToMinutes } from "../../shared/times.js";

export function calculateOpenSlots(db, staffId, date, serviceMinutes, movingId = null) {
    const dayOff = db.prepare("SELECT id FROM days_off WHERE staffId = ? AND date = ?").get(staffId, date);
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
    const hours = db.prepare("SELECT startTime, endTime FROM working_hours WHERE staffId = ? AND weekday = ?").get(staffId, weekday);
    if (dayOff || !hours) return null;

    const startMinutes = timeToMinutes(hours.startTime);
    const endMinutes = timeToMinutes(hours.endTime);
    const bookings = movingId === null
        ? db.prepare("SELECT start, end FROM bookings WHERE staffId = ? AND date = ? AND status != 'cancelled'").all(staffId, date)
        : db.prepare("SELECT start, end FROM bookings WHERE staffId = ? AND date = ? AND status != 'cancelled' AND id != ?").all(staffId, date, movingId);
    const slots = [];
    for (let candidate = startMinutes; candidate + serviceMinutes <= endMinutes; candidate += 15) {
        const end = candidate + serviceMinutes;
        const overlaps = bookings.some((booking) => timeToMinutes(booking.start) < end && timeToMinutes(booking.end) > candidate);
        if (!overlaps) slots.push(minutesToTime(candidate));
    }
    return slots;
}

function readContext(request, db) {
    const staffId = readId(request.params, "id");
    const serviceId = readWholeNumber({ serviceId: Number(request.query.serviceId) }, "serviceId", { min: 1 });
    if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) throw notFound("Staff member not found");
    const service = db.prepare("SELECT minutes FROM services WHERE id = ?").get(serviceId);
    if (!service) throw notFound("Service not found");
    return { staffId, service };
}

export function routes(api, db) {
    api.get("/staff/:id/open-slots", (request, response) => {
        const date = readDate(request.query, "date");
        const { staffId, service } = readContext(request, db);
        let movingId = null;
        if (request.query.movingId !== undefined) {
            movingId = readWholeNumber({ movingId: Number(request.query.movingId) }, "movingId", { min: 1 });
            const movingBooking = db.prepare("SELECT id FROM bookings WHERE id = ? AND staffId = ? AND date = ? AND status != 'cancelled'").get(movingId, staffId, date);
            if (!movingBooking) movingId = null;
        }
        response.json(calculateOpenSlots(db, staffId, date, service.minutes, movingId) ?? []);
    });

    api.get("/staff/:id/free-days", (request, response) => {
        const from = readDate(request.query, "from");
        const days = request.query.days === undefined ? 7 : readWholeNumber({ days: Number(request.query.days) }, "days", { min: 1, max: 31 });
        const { staffId, service } = readContext(request, db);
        const start = new Date(`${from}T00:00:00Z`);
        const result = Array.from({ length: days }, (_unused, index) => {
            const date = new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10);
            const slots = calculateOpenSlots(db, staffId, date, service.minutes);
            let state = "closed";
            if (slots !== null) state = slots.length > 0 ? "open" : "full";
            return { date, state, count: slots?.length ?? 0 };
        });
        response.json(result);
    });
}

