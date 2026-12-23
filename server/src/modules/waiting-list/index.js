import { conflict } from "../../shared/errors.js";
import { readDate, readText } from "../../shared/validation.js";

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
    api.get("/waiting-list", (_request, response) => {
        response.json(db.prepare(`
            SELECT id, name, phone, wants, askedOn, status
            FROM waiting_list
            ORDER BY askedOn, id
        `).all());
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
