import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readDate, readId, readTime, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS working_hours (
        staffId INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
        weekday INTEGER NOT NULL,
        startTime TEXT NOT NULL,
        endTime TEXT NOT NULL,
        PRIMARY KEY (staffId, weekday)
    );
    CREATE TABLE IF NOT EXISTS days_off (
        id INTEGER PRIMARY KEY,
        staffId INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        UNIQUE (staffId, date)
    )
`;

function staffHours(db, staffId) {
    return db.prepare(`
        SELECT weekday, startTime AS "start", endTime AS "end" FROM working_hours
        WHERE staffId = ? ORDER BY weekday
    `).all(staffId);
}

export function routes(api, db) {
    api.get("/staff/:id/hours", (request, response) => {
        const staffId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        response.json(staffHours(db, staffId));
    });

    api.put("/staff/:id/hours", (request, response) => {
        const staffId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }

        const submitted = request.body?.hours;
        if (!Array.isArray(submitted)) {
            throw badRequest("hours must be an array");
        }

        const weekdays = new Set();
        const hours = submitted.map((entry) => {
            const weekday = readWholeNumber(entry, "weekday", { min: 1, max: 7 });
            if (weekdays.has(weekday)) {
                throw badRequest("Use each weekday once");
            }
            weekdays.add(weekday);
            const start = readTime(entry, "start");
            const end = readTime(entry, "end");
            if (end <= start) {
                throw badRequest("end must be after start");
            }
            return { weekday, start, end };
        });

        db.exec("BEGIN");
        try {
            db.prepare("DELETE FROM working_hours WHERE staffId = ?").run(staffId);
            const insert = db.prepare("INSERT INTO working_hours (staffId, weekday, startTime, endTime) VALUES (?, ?, ?, ?)");
            for (const { weekday, start, end } of hours) {
                insert.run(staffId, weekday, start, end);
            }
            db.exec("COMMIT");
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
        response.json(staffHours(db, staffId));
    });

    api.post("/staff/:id/days-off", (request, response) => {
        const staffId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        const date = readDate(request.body, "date");
        if (db.prepare("SELECT id FROM days_off WHERE staffId = ? AND date = ?").get(staffId, date)) {
            throw conflict("Already a day off");
        }
        const result = db.prepare("INSERT INTO days_off (staffId, date) VALUES (?, ?)").run(staffId, date);
        response.status(201).json({ id: Number(result.lastInsertRowid), date });
    });

    api.get("/staff/:id/days-off", (request, response) => {
        const staffId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        response.json(db.prepare("SELECT id, date FROM days_off WHERE staffId = ? ORDER BY date").all(staffId));
    });

    api.delete("/staff/:id/days-off/:dayOffId", (request, response) => {
        const staffId = readId(request.params, "id");
        const dayOffId = readId(request.params, "dayOffId");
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        const result = db.prepare("DELETE FROM days_off WHERE staffId = ? AND id = ?").run(staffId, dayOffId);
        if (result.changes === 0) {
            throw notFound("Day off not found");
        }
        response.status(204).end();
    });

    api.get("/staff/:id/working-day", (request, response) => {
        const staffId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(staffId)) {
            throw notFound("Staff member not found");
        }
        const date = readDate(request.query, "date");
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
        const hours = db.prepare("SELECT startTime AS start, endTime AS end FROM working_hours WHERE staffId = ? AND weekday = ?").get(staffId, weekday);
        const dayOff = db.prepare("SELECT id FROM days_off WHERE staffId = ? AND date = ?").get(staffId, date);
        if (!hours || dayOff) {
            response.json({ date, working: false, start: null, end: null });
            return;
        }
        response.json({ date, working: true, start: hours.start, end: hours.end });
    });
}
