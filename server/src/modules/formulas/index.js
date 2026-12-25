import { conflict, notFound, badRequest } from "../../shared/errors.js";
import { readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS formulas (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE
    );
    CREATE TABLE IF NOT EXISTS formula_parts (
        id INTEGER PRIMARY KEY,
        formulaId INTEGER NOT NULL REFERENCES formulas(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        shade TEXT NOT NULL,
        grams INTEGER NOT NULL
    )
`;

export function routes(api, db) {
    api.get("/formulas", (_request, response) => {
        const formulas = db.prepare("SELECT id, name FROM formulas ORDER BY name COLLATE NOCASE, name").all();
        const partQuery = db.prepare("SELECT shade, grams FROM formula_parts WHERE formulaId = ? ORDER BY position");
        response.json(formulas.map((formula) => {
            const parts = partQuery.all(formula.id);
            return { ...formula, parts, totalGrams: parts.reduce((total, part) => total + part.grams, 0) };
        }));
    });

    api.post("/formulas", (request, response) => {
        const name = readText(request.body, "name");
        const submittedParts = request.body?.parts;
        if (!Array.isArray(submittedParts) || submittedParts.length === 0) {
            throw badRequest("Add at least one part");
        }
        const parts = submittedParts.map((part) => ({
            shade: readText(part, "shade"),
            grams: readWholeNumber(part, "grams", { min: 1 }),
        }));
        if (db.prepare("SELECT id FROM formulas WHERE name = ? COLLATE NOCASE").get(name)) {
            throw conflict("Formula already exists");
        }
        const result = db.prepare("INSERT INTO formulas (name) VALUES (?)").run(name);
        const id = Number(result.lastInsertRowid);
        const insertPart = db.prepare("INSERT INTO formula_parts (formulaId, position, shade, grams) VALUES (?, ?, ?, ?)");
        parts.forEach((part, position) => insertPart.run(id, position, part.shade, part.grams));
        response.status(201).json({ id, name, parts, totalGrams: parts.reduce((total, part) => total + part.grams, 0) });
    });

    api.get("/formulas/:id/mix", (request, response) => {
        const id = readId(request.params, "id");
        const queryGrams = request.query.grams;
        const grams = readWholeNumber(
            queryGrams === undefined ? {} : { grams: Number(queryGrams) },
            "grams",
            { min: 1, max: 1000 },
        );
        const formula = db.prepare("SELECT id, name FROM formulas WHERE id = ?").get(id);
        if (!formula) throw notFound("Formula not found");
        const parts = db.prepare("SELECT shade, grams FROM formula_parts WHERE formulaId = ? ORDER BY position").all(id);
        const originalTotal = parts.reduce((total, part) => total + part.grams, 0);
        const mixedParts = parts.map((part) => ({
            shade: part.shade,
            grams: Math.floor((part.grams * grams / originalTotal) + 0.5),
        }));
        response.json({
            name: formula.name,
            parts: mixedParts,
            totalGrams: mixedParts.reduce((total, part) => total + part.grams, 0),
        });
    });

    api.delete("/formulas/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM formulas WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Formula not found");
        response.status(204).end();
    });
}
