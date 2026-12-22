import { badRequest, notFound } from "../../shared/errors.js";
import { readId, readText, readWholeNumber } from "../../shared/validation.js";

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
    api.post("/services", (request, response) => {
        const name = readText(request.body, "name");
        const minutes = readWholeNumber(request.body, "minutes", { min: 5, max: 480 });
        if (minutes % 5 !== 0) {
            throw badRequest("minutes must be a multiple of 5");
        }
        const priceCents = readWholeNumber(request.body, "priceCents", { min: 0 });
        const result = db.prepare(
            "INSERT INTO services (name, minutes, priceCents, archived) VALUES (?, ?, ?, 0)",
        ).run(name, minutes, priceCents);
        response.status(201).json({ id: Number(result.lastInsertRowid), name, minutes, priceCents, archived: false });
    });

    api.get("/services", (_request, response) => {
        const services = db.prepare(
            "SELECT id, name, minutes, priceCents, archived FROM services ORDER BY name COLLATE NOCASE",
        ).all().map((service) => ({ ...service, id: Number(service.id), archived: Boolean(service.archived) }));
        response.json(services);
    });

    api.get("/services/:id", (request, response) => {
        const id = readId(request.params, "id");
        const service = db.prepare(
            "SELECT id, name, minutes, priceCents, archived FROM services WHERE id = ?",
        ).get(id);
        if (!service) {
            throw notFound("Service not found");
        }
        response.json({ ...service, id: Number(service.id), archived: Boolean(service.archived) });
    });
}
