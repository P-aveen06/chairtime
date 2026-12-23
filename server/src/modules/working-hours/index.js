import { badRequest, notFound } from "../../shared/errors.js";
import { readId, readTime, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS working_hours (
        staffId INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
        weekday INTEGER NOT NULL,
        startTime TEXT NOT NULL,
        endTime TEXT NOT NULL,
        PRIMARY KEY (staffId, weekday)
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
}
