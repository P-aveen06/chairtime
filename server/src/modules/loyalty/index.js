import { conflict, notFound } from "../../shared/errors.js";
import { readDate, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS loyalty_cards (
        id INTEGER PRIMARY KEY,
        holder TEXT NOT NULL COLLATE NOCASE UNIQUE,
        freeVisits INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS loyalty_stamps (
        id INTEGER PRIMARY KEY,
        cardId INTEGER NOT NULL REFERENCES loyalty_cards(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        UNIQUE(cardId, date)
    )
`;

export function routes(api, db) {
    api.get("/loyalty-cards", (_request, response) => {
        const cards = db.prepare(`
            SELECT cards.id, cards.holder, COUNT(stamps.id) AS stamps, cards.freeVisits
            FROM loyalty_cards AS cards
            LEFT JOIN loyalty_stamps AS stamps ON stamps.cardId = cards.id
            GROUP BY cards.id
            ORDER BY cards.holder COLLATE NOCASE, cards.holder
        `).all();
        response.json(cards);
    });

    api.post("/loyalty-cards", (request, response) => {
        const holder = readText(request.body, "holder");
        const duplicate = db.prepare("SELECT id FROM loyalty_cards WHERE holder = ? COLLATE NOCASE").get(holder);
        if (duplicate) {
            throw conflict("Card already exists");
        }
        const result = db.prepare("INSERT INTO loyalty_cards (holder) VALUES (?)").run(holder);
        response.status(201).json({ id: Number(result.lastInsertRowid), holder, stamps: 0, freeVisits: 0 });
    });

    api.post("/loyalty-cards/:id/stamps", (request, response) => {
        const id = readId(request.params, "id");
        const date = readDate(request.body, "date");
        const card = db.prepare("SELECT id, holder, freeVisits FROM loyalty_cards WHERE id = ?").get(id);
        if (!card) {
            throw notFound("Card not found");
        }
        const existingStamp = db.prepare("SELECT id FROM loyalty_stamps WHERE cardId = ? AND date = ?").get(id, date);
        if (existingStamp) {
            throw conflict("Already stamped on this date");
        }
        db.prepare("INSERT INTO loyalty_stamps (cardId, date) VALUES (?, ?)").run(id, date);
        const stamps = db.prepare("SELECT COUNT(*) AS count FROM loyalty_stamps WHERE cardId = ?").get(id).count;
        response.status(201).json({ id, holder: card.holder, stamps, freeVisits: card.freeVisits });
    });
}
