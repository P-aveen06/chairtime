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
    );
    CREATE TABLE IF NOT EXISTS loyalty_free_visits (
        id INTEGER PRIMARY KEY,
        cardId INTEGER NOT NULL REFERENCES loyalty_cards(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        UNIQUE(cardId, date)
    )
`;

export function routes(api, db) {
    const cardWithCounts = (id) => db.prepare(`
        SELECT cards.id, cards.holder,
            COUNT(stamps.id) - 10 * (SELECT COUNT(*) FROM loyalty_free_visits WHERE cardId = cards.id) AS stamps,
            MAX(0, CAST((COUNT(stamps.id) - 10 * (SELECT COUNT(*) FROM loyalty_free_visits WHERE cardId = cards.id)) / 10 AS INTEGER)) AS freeVisits
        FROM loyalty_cards AS cards
        LEFT JOIN loyalty_stamps AS stamps ON stamps.cardId = cards.id
        WHERE cards.id = ?
        GROUP BY cards.id
    `).get(id);

    api.get("/loyalty-cards", (_request, response) => {
        const cards = db.prepare(`
            SELECT cards.id, cards.holder,
                COUNT(stamps.id) - 10 * (SELECT COUNT(*) FROM loyalty_free_visits WHERE cardId = cards.id) AS stamps,
                MAX(0, CAST((COUNT(stamps.id) - 10 * (SELECT COUNT(*) FROM loyalty_free_visits WHERE cardId = cards.id)) / 10 AS INTEGER)) AS freeVisits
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
        response.status(201).json(cardWithCounts(id));
    });

    api.post("/loyalty-cards/:id/free-visits", (request, response) => {
        const id = readId(request.params, "id");
        const date = readDate(request.body, "date");
        const card = cardWithCounts(id);
        if (!card) {
            throw notFound("Card not found");
        }
        if (card.stamps < 10) {
            throw conflict("Not enough stamps");
        }
        const alreadyRedeemed = db.prepare("SELECT id FROM loyalty_free_visits WHERE cardId = ? AND date = ?").get(id, date);
        if (alreadyRedeemed) {
            throw conflict("Already redeemed on this date");
        }
        db.prepare("INSERT INTO loyalty_free_visits (cardId, date) VALUES (?, ?)").run(id, date);
        response.status(201).json(cardWithCounts(id));
    });

    api.get("/loyalty-cards/:id", (request, response) => {
        const id = readId(request.params, "id");
        const card = cardWithCounts(id);
        if (!card) {
            throw notFound("Card not found");
        }
        const history = db.prepare(`
            SELECT date, kind FROM (
                SELECT date, 'stamp' AS kind FROM loyalty_stamps WHERE cardId = ?
                UNION ALL
                SELECT date, 'free visit' AS kind FROM loyalty_free_visits WHERE cardId = ?
            ) ORDER BY date DESC, kind
        `).all(id, id);
        response.json({ ...card, history });
    });
}
