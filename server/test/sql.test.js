import assert from "node:assert/strict";
import test from "node:test";
import { openDatabase } from "../src/db.js";
import { updateRow } from "../src/shared/sql.js";

function openNotes(t) {
    const db = openDatabase(":memory:");
    t.after(() => db.close());
    db.exec("CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT)");
    db.prepare("INSERT INTO notes (title, body) VALUES (?, ?)").run("Buy milk", null);
    return db;
}

test("updates the named columns and returns the updated row", (t) => {
    const db = openNotes(t);

    assert.deepEqual({ ...updateRow(db, "notes", 1, { title: "Buy oat milk", body: "2 litres" }) }, {
        id: 1,
        title: "Buy oat milk",
        body: "2 litres",
    });
});

test("clears a column when it is given null", (t) => {
    const db = openNotes(t);
    updateRow(db, "notes", 1, { body: "2 litres" });

    assert.equal(updateRow(db, "notes", 1, { body: null }).body, null);
});

test("returns the current row when there is nothing to change", (t) => {
    const db = openNotes(t);

    assert.equal(updateRow(db, "notes", 1, {}).title, "Buy milk");
});

test("returns undefined when no row has the id", (t) => {
    const db = openNotes(t);

    assert.equal(updateRow(db, "notes", 99, { title: "Nope" }), undefined);
    assert.equal(updateRow(db, "notes", 99, {}), undefined);
});
