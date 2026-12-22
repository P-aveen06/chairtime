import { DatabaseSync } from "node:sqlite";

export function openDatabase(file) {
    const db = new DatabaseSync(file);
    db.exec("PRAGMA foreign_keys = ON");
    return db;
}
