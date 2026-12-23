import { badRequest, notFound } from "../../shared/errors.js";
import { readDate, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY,
        date TEXT NOT NULL,
        score INTEGER NOT NULL,
        comment TEXT
    )
`;

export function routes(api, db) {
    api.get("/feedback/summary", (request, response) => {
        const from = readDate(request.query, "from", { optional: true });
        const to = readDate(request.query, "to", { optional: true });
        const conditions = [];
        const values = [];
        if (from !== null) {
            conditions.push("date >= ?");
            values.push(from);
        }
        if (to !== null) {
            conditions.push("date <= ?");
            values.push(to);
        }
        const where = conditions.length === 0 ? "" : ` WHERE ${conditions.join(" AND ")}`;
        const rows = db.prepare(`SELECT score, COUNT(*) AS count FROM feedback${where} GROUP BY score`).all(...values);
        const scores = [5, 4, 3, 2, 1].map((score) => ({ score, count: 0 }));
        let count = 0;
        let total = 0;
        for (const row of rows) {
            const scoreCount = Number(row.count);
            scores.find((entry) => entry.score === row.score).count = scoreCount;
            count += scoreCount;
            total += row.score * scoreCount;
        }
        response.json({ count, average: count === 0 ? null : Math.round((total / count) * 10) / 10, scores });
    });

    api.get("/feedback", (_request, response) => {
        response.json(db.prepare("SELECT id, date, score, comment FROM feedback ORDER BY date DESC, id DESC").all());
    });

    api.post("/feedback", (request, response) => {
        const { date, score, comment } = request.body ?? {};
        const cleanDate = readDate({ date }, "date");
        const cleanScore = readWholeNumber({ score }, "score", { min: 1, max: 5 });
        const cleanComment = readText({ comment }, "comment", { optional: true });
        if (cleanComment !== null && cleanComment.length > 500) {
            throw badRequest("comment must be at most 500 characters");
        }
        const result = db.prepare("INSERT INTO feedback (date, score, comment) VALUES (?, ?, ?)").run(cleanDate, cleanScore, cleanComment);
        response.status(201).json({ id: Number(result.lastInsertRowid), date: cleanDate, score: cleanScore, comment: cleanComment });
    });

    api.delete("/feedback/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM feedback WHERE id = ?").run(id);
        if (result.changes === 0) {
            throw notFound("Feedback not found");
        }
        response.status(204).end();
    });
}
