import { conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText } from "../../shared/validation.js";

const STATUSES = ["waiting", "offered", "booked"];
const ALLOWED_MOVES = {
    waiting: ["offered"],
    offered: ["booked", "waiting"],
    booked: [],
};

export const tables = `
    CREATE TABLE IF NOT EXISTS waiting_list (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        wants TEXT NOT NULL,
        askedOn TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'waiting'
    )
`;

export function routes(api, db) {
    api.get("/waiting-list", (request, response) => {
        const status = readChoice(request.query, "status", STATUSES, { fallback: "waiting" });
        response.json(db.prepare(`
            SELECT id, name, phone, wants, askedOn, status
            FROM waiting_list
            WHERE status = ?
            ORDER BY askedOn, id
        `).all(status));
    });

    api.post("/waiting-list/:id/status", (request, response) => {
        const id = readId(request.params, "id");
        const status = readChoice(request.body, "status", STATUSES);
        const current = db.prepare("SELECT status FROM waiting_list WHERE id = ?").get(id);
        if (!current) {
            throw notFound("Entry not found");
        }
        if (!ALLOWED_MOVES[current.status].includes(status)) {
            throw conflict(`Status change not allowed: ${current.status} to ${status}`);
        }
        db.prepare("UPDATE waiting_list SET status = ? WHERE id = ?").run(status, id);
        response.json(db.prepare("SELECT id, name, phone, wants, askedOn, status FROM waiting_list WHERE id = ?").get(id));
    });

    api.post("/waiting-list", (request, response) => {
        const name = readText(request.body, "name");
        const phone = readText(request.body, "phone");
        const wants = readText(request.body, "wants");
        const askedOn = readDate(request.body, "askedOn");
        const duplicate = db.prepare("SELECT id FROM waiting_list WHERE status = 'waiting' AND REPLACE(phone, ' ', '') = ?").get(phone.replaceAll(" ", ""));
        if (duplicate) {
            throw conflict("Already on the waiting list");
        }
        const result = db.prepare("INSERT INTO waiting_list (name, phone, wants, askedOn) VALUES (?, ?, ?, ?)").run(name, phone, wants, askedOn);
        response.status(201).json({ id: Number(result.lastInsertRowid), name, phone, wants, askedOn, status: "waiting" });
    });
}
