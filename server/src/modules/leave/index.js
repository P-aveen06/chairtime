import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS leave_requests (
        id INTEGER PRIMARY KEY,
        person TEXT NOT NULL,
        firstDay TEXT NOT NULL,
        lastDay TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'asked'
    )
`;

function daysBetween(firstDay, lastDay) {
    const first = Date.parse(`${firstDay}T00:00:00Z`);
    const last = Date.parse(`${lastDay}T00:00:00Z`);
    return Math.round((last - first) / 86400000) + 1;
}

export function routes(api, db) {
    api.get("/leave", (_request, response) => {
        const rows = db.prepare("SELECT id, person, firstDay, lastDay, reason, status FROM leave_requests ORDER BY firstDay, id").all();
        response.json(rows.map((row) => ({ ...row, days: daysBetween(row.firstDay, row.lastDay) })));
    });

    api.post("/leave/:id/answer", (request, response) => {
        const id = readId(request.params, "id");
        const status = readChoice(request.body, "status", ["approved", "declined"]);
        const existing = db.prepare("SELECT status FROM leave_requests WHERE id = ?").get(id);
        if (!existing) {
            throw notFound("Request not found");
        }
        if (existing.status !== "asked") {
            throw conflict("Already answered");
        }
        db.prepare("UPDATE leave_requests SET status = ? WHERE id = ?").run(status, id);
        response.json({ status });
    });

    api.get("/leave/away", (request, response) => {
        const date = readDate(request.query, "date");
        const rows = db.prepare(`
            SELECT person FROM leave_requests
            WHERE status = 'approved' AND firstDay <= ? AND lastDay >= ?
            ORDER BY person
        `).all(date, date);
        response.json(rows.map(({ person }) => person));
    });

    api.post("/leave", (request, response) => {
        const person = readText(request.body, "person");
        const firstDay = readDate(request.body, "firstDay");
        const lastDay = readDate(request.body, "lastDay");
        const reason = readText(request.body, "reason");
        if (lastDay < firstDay) {
            throw badRequest("lastDay must not be before firstDay");
        }
        const overlap = db.prepare(`
            SELECT 1 FROM leave_requests
            WHERE LOWER(person) = LOWER(?) AND firstDay <= ? AND lastDay >= ?
        `).get(person, lastDay, firstDay);
        if (overlap) {
            throw conflict("Already asked for these days");
        }
        const result = db.prepare(`
            INSERT INTO leave_requests (person, firstDay, lastDay, reason, status)
            VALUES (?, ?, ?, ?, 'asked')
        `).run(person, firstDay, lastDay, reason);
        response.status(201).json({
            id: Number(result.lastInsertRowid), person, firstDay, lastDay, reason,
            days: daysBetween(firstDay, lastDay), status: "asked",
        });
    });
}
