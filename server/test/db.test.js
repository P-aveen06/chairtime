import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { openDatabase } from "../src/db.js";
import { withTempFolder } from "./support.js";

test("turns foreign keys on for every database it opens", (t) => {
    const db = openDatabase(":memory:");
    t.after(() => db.close());

    assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
});

test("refuses a row that points at a missing parent", (t) => {
    const db = openDatabase(":memory:");
    t.after(() => db.close());
    db.exec("CREATE TABLE parents (id INTEGER PRIMARY KEY); CREATE TABLE children (parent_id INTEGER REFERENCES parents(id))");

    assert.throws(() => db.prepare("INSERT INTO children (parent_id) VALUES (?)").run(99), /FOREIGN KEY/);
});

test("opens a database file, creating it when it does not exist", async (t) => {
    await withTempFolder(t, "db-", (folder) => {
        const file = join(folder, "data.db");
        const db = openDatabase(file);
        t.after(() => db.close());

        db.exec("CREATE TABLE notes (id INTEGER PRIMARY KEY)");
        assert.equal(existsSync(file), true);
    });
});
