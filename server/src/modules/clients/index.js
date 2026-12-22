import { conflict } from "../../shared/errors.js";
import { readEmail, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS clients (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT
    )
`;

export function routes(api, db) {
    api.get("/clients", (request, response) => {
        const query = typeof request.query.q === "string" ? request.query.q.trim() : "";
        const clients = db.prepare(`
            SELECT id, name, phone, email FROM clients
            WHERE ? = ''
                OR name LIKE '%' || ? || '%' COLLATE NOCASE
                OR REPLACE(phone, ' ', '') LIKE '%' || ? || '%'
            ORDER BY name COLLATE NOCASE, name
        `).all(query, query, query.replaceAll(" ", ""));
        response.json(clients);
    });

    api.post("/clients", (request, response) => {
        const { name, phone, email } = request.body ?? {};
        const cleanName = readText({ name }, "name");
        const cleanPhone = readText({ phone }, "phone");
        const cleanEmail = readEmail({ email }, "email", { optional: true });
        const duplicate = db.prepare("SELECT id FROM clients WHERE REPLACE(phone, ' ', '') = ?").get(cleanPhone.replaceAll(" ", ""));
        if (duplicate) {
            throw conflict("Phone number already used");
        }
        const result = db.prepare("INSERT INTO clients (name, phone, email) VALUES (?, ?, ?)").run(cleanName, cleanPhone, cleanEmail);
        response.status(201).json({ id: Number(result.lastInsertRowid), name: cleanName, phone: cleanPhone, email: cleanEmail });
    });
}
