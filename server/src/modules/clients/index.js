import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readDate, readEmail, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS clients (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT
    );
    CREATE TABLE IF NOT EXISTS client_notes (
        id INTEGER PRIMARY KEY,
        clientId INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        text TEXT NOT NULL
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

    api.get("/clients/:id", (request, response) => {
        const id = readId(request.params, "id");
        const client = db.prepare("SELECT id, name, phone, email FROM clients WHERE id = ?").get(id);
        if (!client) {
            throw notFound("Client not found");
        }
        response.json(client);
    });

    api.get("/clients/:id/notes", (request, response) => {
        const clientId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM clients WHERE id = ?").get(clientId)) {
            throw notFound("Client not found");
        }
        const notes = db.prepare(`
            SELECT id, date, text FROM client_notes WHERE clientId = ?
            ORDER BY date DESC, id DESC
        `).all(clientId);
        response.json(notes);
    });

    api.post("/clients/:id/notes", (request, response) => {
        const clientId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM clients WHERE id = ?").get(clientId)) {
            throw notFound("Client not found");
        }
        const { date, text } = request.body ?? {};
        const cleanDate = readDate({ date }, "date");
        const cleanText = readText({ text }, "text");
        if (cleanText.length > 300) {
            throw badRequest("text must be at most 300 characters");
        }
        const result = db.prepare("INSERT INTO client_notes (clientId, date, text) VALUES (?, ?, ?)").run(clientId, cleanDate, cleanText);
        response.status(201).json({ id: Number(result.lastInsertRowid), clientId, date: cleanDate, text: cleanText });
    });

    api.delete("/clients/:id/notes/:noteId", (request, response) => {
        const clientId = readId(request.params, "id");
        const noteId = readId(request.params, "noteId");
        const result = db.prepare("DELETE FROM client_notes WHERE id = ? AND clientId = ?").run(noteId, clientId);
        if (result.changes === 0) {
            throw notFound("Note not found");
        }
        response.status(204).end();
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
