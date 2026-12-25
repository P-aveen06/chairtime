import { badRequest } from "../../shared/errors.js";
import { readDate, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS tip_shares (
        id INTEGER PRIMARY KEY,
        date TEXT NOT NULL,
        totalCents INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tip_share_people (
        id INTEGER PRIMARY KEY,
        tipShareId INTEGER NOT NULL REFERENCES tip_shares(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        name TEXT NOT NULL,
        hours INTEGER NOT NULL,
        shareCents INTEGER NOT NULL
    )
`;

export function routes(api, db) {
    const readShare = (row) => ({
        id: Number(row.id),
        date: row.date,
        totalCents: Number(row.totalCents),
        people: db.prepare(`
            SELECT name, hours, shareCents FROM tip_share_people
            WHERE tipShareId = ? ORDER BY position
        `).all(row.id).map((person) => ({
            name: person.name,
            hours: Number(person.hours),
            shareCents: Number(person.shareCents),
        })),
    });

    api.get("/tip-shares", (_request, response) => {
        const rows = db.prepare("SELECT id, date, totalCents FROM tip_shares ORDER BY date DESC, id DESC").all();
        response.json(rows.map(readShare));
    });

    api.post("/tip-shares", (request, response) => {
        const body = request.body ?? {};
        const date = readDate(body, "date");
        const totalCents = readWholeNumber(body, "totalCents", { min: 1 });
        if (!Array.isArray(body.people) || body.people.length === 0) {
            throw badRequest("Add at least one person");
        }
        const people = body.people.map((person) => ({
            name: readText(person, "name"),
            hours: readWholeNumber(person, "hours", { min: 1, max: 24 }),
        }));
        const totalHours = people.reduce((sum, person) => sum + person.hours, 0);
        let allocated = 0;
        const shares = people.map((person) => {
            const shareCents = Math.floor((totalCents * person.hours) / totalHours);
            allocated += shareCents;
            return shareCents;
        });
        for (let remainder = totalCents - allocated, index = 0; remainder > 0; remainder -= 1, index += 1) {
            shares[index % shares.length] += 1;
        }

        const result = db.prepare("INSERT INTO tip_shares (date, totalCents) VALUES (?, ?)").run(date, totalCents);
        const id = Number(result.lastInsertRowid);
        const insertPerson = db.prepare(`
            INSERT INTO tip_share_people (tipShareId, position, name, hours, shareCents)
            VALUES (?, ?, ?, ?, ?)
        `);
        people.forEach((person, index) => insertPerson.run(id, index, person.name, person.hours, shares[index]));
        response.status(201).json(readShare({ id, date, totalCents }));
    });
}
