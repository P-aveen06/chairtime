import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { updateRow } from "../../shared/sql.js";
import { readChanges, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS staff (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        title TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1
    )
`;

export function routes(api, db) {
    api.get("/staff", (request, response) => {
        const active = request.query.active === "false" ? 0 : 1;
        const staff = db.prepare(`
            SELECT id, name, title, active FROM staff WHERE active = ?
            ORDER BY name COLLATE NOCASE, name
        `).all(active).map((member) => ({ ...member, active: Boolean(member.active) }));
        response.json(staff);
    });

    api.get("/staff/:id", (request, response) => {
        const id = readId(request.params, "id");
        const member = db.prepare("SELECT id, name, title, active FROM staff WHERE id = ?").get(id);
        if (!member) {
            throw notFound("Staff member not found");
        }
        response.json({ ...member, active: Boolean(member.active) });
    });

    api.patch("/staff/:id", (request, response) => {
        const id = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM staff WHERE id = ?").get(id)) {
            throw notFound("Staff member not found");
        }
        const changes = readChanges(request.body, {
            name: readText,
            title: readText,
            active: (body, field) => {
                if (typeof body[field] !== "boolean") {
                    throw badRequest("active must be true or false");
                }
                return body[field] ? 1 : 0;
            },
        });
        if (changes.name !== undefined) {
            const duplicate = db.prepare("SELECT id FROM staff WHERE name = ? COLLATE NOCASE AND id != ?").get(changes.name, id);
            if (duplicate) {
                throw conflict("Staff member already exists");
            }
        }
        const member = updateRow(db, "staff", id, changes);
        response.json({ ...member, active: Boolean(member.active) });
    });

    api.post("/staff", (request, response) => {
        const { name, title } = request.body ?? {};
        const cleanName = readText({ name }, "name");
        const cleanTitle = readText({ title }, "title");
        const duplicate = db.prepare("SELECT id FROM staff WHERE name = ? COLLATE NOCASE").get(cleanName);
        if (duplicate) {
            throw conflict("Staff member already exists");
        }
        const result = db.prepare("INSERT INTO staff (name, title) VALUES (?, ?)").run(cleanName, cleanTitle);
        response.status(201).json({ id: Number(result.lastInsertRowid), name: cleanName, title: cleanTitle, active: true });
    });
}
