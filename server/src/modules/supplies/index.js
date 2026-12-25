import { conflict, notFound, badRequest } from "../../shared/errors.js";
import { readDate, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS supplies (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        unit TEXT NOT NULL,
        amount INTEGER NOT NULL,
        lowest INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS supply_changes (
        id INTEGER PRIMARY KEY,
        supplyId INTEGER NOT NULL REFERENCES supplies(id) ON DELETE CASCADE,
        change INTEGER NOT NULL,
        date TEXT NOT NULL,
        amount INTEGER NOT NULL
    )
`;

export function routes(api, db) {
    api.get("/supplies", (request, response) => {
        const supplies = db.prepare(`
            SELECT id, name, unit, amount, lowest, amount <= lowest AS low
            FROM supplies
            WHERE ? = 0 OR amount <= lowest
            ORDER BY name COLLATE NOCASE, name
        `).all(request.query.low === "true" ? 1 : 0);
        response.json(supplies.map((supply) => ({ ...supply, low: Boolean(supply.low) })));
    });

    api.get("/supplies/:id/changes", (request, response) => {
        const id = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM supplies WHERE id = ?").get(id)) throw notFound("Supply not found");
        response.json(db.prepare("SELECT id, change, date, amount FROM supply_changes WHERE supplyId = ? ORDER BY id DESC").all(id));
    });

    api.post("/supplies/:id/changes", (request, response) => {
        const id = readId(request.params, "id");
        const change = readWholeNumber(request.body, "change");
        const date = readDate(request.body, "date");
        if (change === 0) throw badRequest("change must not be 0");
        const supply = db.prepare("SELECT amount FROM supplies WHERE id = ?").get(id);
        if (!supply) throw notFound("Supply not found");
        const amount = supply.amount + change;
        if (amount < 0) throw conflict("Not that many left");
        const result = db.prepare("INSERT INTO supply_changes (supplyId, change, date, amount) VALUES (?, ?, ?, ?)").run(id, change, date, amount);
        db.prepare("UPDATE supplies SET amount = ? WHERE id = ?").run(amount, id);
        response.status(201).json({ id: Number(result.lastInsertRowid), change, date, amount });
    });

    api.post("/supplies", (request, response) => {
        const { name, unit, amount, lowest } = request.body ?? {};
        const cleanName = readText({ name }, "name");
        const cleanUnit = readText({ unit }, "unit");
        const cleanAmount = readWholeNumber({ amount }, "amount", { min: 0 });
        const cleanLowest = readWholeNumber({ lowest }, "lowest", { min: 0 });
        if (db.prepare("SELECT id FROM supplies WHERE name = ? COLLATE NOCASE").get(cleanName)) {
            throw conflict("Supply already exists");
        }
        const result = db.prepare("INSERT INTO supplies (name, unit, amount, lowest) VALUES (?, ?, ?, ?)").run(cleanName, cleanUnit, cleanAmount, cleanLowest);
        response.status(201).json({
            id: Number(result.lastInsertRowid),
            name: cleanName,
            unit: cleanUnit,
            amount: cleanAmount,
            lowest: cleanLowest,
            low: cleanAmount <= cleanLowest,
        });
    });

    api.delete("/supplies/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM supplies WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Supply not found");
        response.status(204).end();
    });
}
