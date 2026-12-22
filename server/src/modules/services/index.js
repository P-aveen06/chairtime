import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { updateRow } from "../../shared/sql.js";
import { readChanges, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS services (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        minutes INTEGER NOT NULL,
        priceCents INTEGER NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0
    )
`;

export function routes(api, db) {
    api.get("/services", (request, response) => {
        const archived = request.query.archived === "true";
        const services = db.prepare(`
            SELECT id, name, minutes, priceCents, archived
            FROM services WHERE archived = ?
            ORDER BY name COLLATE NOCASE, name
        `).all(archived ? 1 : 0).map((service) => ({ ...service, archived: Boolean(service.archived) }));
        response.json(services);
    });

    api.get("/services/:id", (request, response) => {
        const id = readId(request.params, "id");
        const service = db.prepare(`
            SELECT id, name, minutes, priceCents, archived
            FROM services WHERE id = ?
        `).get(id);
        if (!service) {
            throw notFound("Service not found");
        }
        response.json({ ...service, archived: Boolean(service.archived) });
    });

    api.post("/services", (request, response) => {
        const { name, minutes, priceCents } = request.body ?? {};
        const cleanName = readText({ name }, "name");
        const cleanMinutes = readWholeNumber({ minutes }, "minutes", { min: 5, max: 480 });
        if (cleanMinutes % 5 !== 0) {
            throw badRequest("minutes must be a multiple of 5");
        }
        const cleanPriceCents = readWholeNumber({ priceCents }, "priceCents", { min: 0 });
        assertUniqueName(db, cleanName);
        const result = db.prepare(`
            INSERT INTO services (name, minutes, priceCents) VALUES (?, ?, ?)
        `).run(cleanName, cleanMinutes, cleanPriceCents);
        response.status(201).json({
            id: Number(result.lastInsertRowid),
            name: cleanName,
            minutes: cleanMinutes,
            priceCents: cleanPriceCents,
            archived: false,
        });
    });

    api.patch("/services/:id", (request, response) => {
        const id = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM services WHERE id = ?").get(id)) {
            throw notFound("Service not found");
        }
        const changes = readChanges(request.body, {
            name: readText,
            minutes: (body, field) => {
                const minutes = readWholeNumber(body, field, { min: 5, max: 480 });
                if (minutes % 5 !== 0) {
                    throw badRequest("minutes must be a multiple of 5");
                }
                return minutes;
            },
            priceCents: (body, field) => readWholeNumber(body, field, { min: 0 }),
            archived: (body, field) => {
                if (typeof body[field] !== "boolean") {
                    throw badRequest("archived must be true or false");
                }
                return body[field] ? 1 : 0;
            },
        });
        if (changes.name !== undefined) {
            assertUniqueName(db, changes.name, id);
        }
        const service = updateRow(db, "services", id, changes);
        response.json({ ...service, archived: Boolean(service.archived) });
    });
}

function assertUniqueName(db, name, exceptId) {
    const duplicate = exceptId === undefined
        ? db.prepare("SELECT id FROM services WHERE name = ? COLLATE NOCASE").get(name)
        : db.prepare("SELECT id FROM services WHERE name = ? COLLATE NOCASE AND id != ?").get(name, exceptId);
    if (duplicate) {
        throw conflict("Service already exists");
    }
}
