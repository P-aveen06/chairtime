import { conflict } from "../../shared/errors.js";
import { readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS supplies (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        unit TEXT NOT NULL,
        amount INTEGER NOT NULL,
        lowest INTEGER NOT NULL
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
}
