import { notFound } from "../../shared/errors.js";
import { readDate, readId, readWholeNumber } from "../../shared/validation.js";

export function routes(api, db) {
    api.get("/staff/:id/open-slots", (request, response) => {
        const staffId = readId(request.params, "id");
        const date = readDate(request.query, "date");
        const serviceId = readWholeNumber({ serviceId: Number(request.query.serviceId) }, "serviceId", { min: 1 });

        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        const service = db.prepare("SELECT minutes FROM services WHERE id = ?").get(serviceId);
        if (!service) throw notFound("Service not found");

        const dayOff = db.prepare("SELECT id FROM days_off WHERE staffId = ? AND date = ?").get(staffId, date);
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
        const hours = db.prepare("SELECT startTime, endTime FROM working_hours WHERE staffId = ? AND weekday = ?").get(staffId, weekday);
        if (dayOff || !hours) {
            response.json([]);
            return;
        }

        const startMinutes = timeToMinutes(hours.startTime);
        const endMinutes = timeToMinutes(hours.endTime);
        const bookings = db.prepare("SELECT start, end FROM bookings WHERE staffId = ? AND date = ? AND status != 'cancelled'").all(staffId, date);
        const slots = [];
        for (let candidate = startMinutes; candidate + service.minutes <= endMinutes; candidate += 15) {
            const end = candidate + service.minutes;
            const overlaps = bookings.some((booking) => timeToMinutes(booking.start) < end && timeToMinutes(booking.end) > candidate);
            if (!overlaps) slots.push(minutesToTime(candidate));
        }
        response.json(slots);
    });
}

function timeToMinutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

function minutesToTime(minutes) {
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
