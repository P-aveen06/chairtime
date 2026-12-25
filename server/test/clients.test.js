import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("clients can be created, listed, and searched by name or phone", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/clients"), { status: 200, body: [] });
    const created = await request("POST", "/api/clients", { name: "Meera Iyer", phone: "555 0102", email: "meera@example.com" });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { id: 1, name: "Meera Iyer", phone: "555 0102", email: "meera@example.com" });
    assert.equal(typeof created.body.id, "number");
    const withoutEmail = await request("POST", "/api/clients", { name: "Omar Voss", phone: "777 2200" });
    assert.deepEqual(withoutEmail.body, { id: 2, name: "Omar Voss", phone: "777 2200", email: null });
    assert.deepEqual((await request("GET", "/api/clients?q=mee")).body.map(({ name }) => name), ["Meera Iyer"]);
    assert.deepEqual((await request("GET", "/api/clients?q=MEE")).body.map(({ name }) => name), ["Meera Iyer"]);
    assert.deepEqual((await request("GET", "/api/clients?q=5550102")).body.map(({ name, phone }) => ({ name, phone })), [{ name: "Meera Iyer", phone: "555 0102" }]);
});

test("clients are ordered case-insensitively and duplicate phones ignore spaces", async (t) => {
    const request = await startApp(t);
    for (const [name, phone] of [["zulu", "600 3000"], ["Bravo", "600 3001"], ["alpha", "600 3002"]]) {
        assert.equal((await request("POST", "/api/clients", { name, phone })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/clients")).body.map(({ name }) => name), ["alpha", "Bravo", "zulu"]);
    assert.deepEqual(await request("POST", "/api/clients", { name: "Duplicate", phone: "6003000" }), { status: 409, body: { error: "Phone number already used" } });
    assert.equal((await request("POST", "/api/clients", { name: "Distinct", phone: "600 4000" })).status, 201);
});

test("clients can be retrieved and notes can be created, ordered, and deleted", async (t) => {
    const request = await startApp(t);
    const client = await request("POST", "/api/clients", { name: "Talia Example", phone: "555 7140" });
    assert.equal((await request("GET", "/api/clients/1")).body.name, "Talia Example");
    assert.deepEqual(await request("GET", "/api/clients/999999"), { status: 404, body: { error: "Client not found" } });
    assert.deepEqual((await request("GET", "/api/clients/1/notes")).body, []);
    const created = await request("POST", "/api/clients/1/notes", { date: "2027-01-04", text: "Prefers mornings" });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { id: 1, clientId: client.body.id, date: "2027-01-04", text: "Prefers mornings" });
    for (const [date, text] of [["2027-01-05", "Latest first"], ["2027-01-04", "Older second"], ["2027-01-05", "Latest second"]]) {
        assert.equal((await request("POST", "/api/clients/1/notes", { date, text })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/clients/1/notes")).body.map(({ text }) => text), ["Latest second", "Latest first", "Older second", "Prefers mornings"]);
    assert.deepEqual(await request("DELETE", "/api/clients/1/notes/1"), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", "/api/clients/1/notes/1"), { status: 404, body: { error: "Note not found" } });
});

test("note text validation enforces required and 300-character boundaries", async (t) => {
    const request = await startApp(t);
    await request("POST", "/api/clients", { name: "Talia Example", phone: "555 7140" });
    assert.deepEqual(await request("POST", "/api/clients/1/notes", { date: "2027-01-04", text: "   " }), {
        status: 400, body: { error: "text is required" },
    });
    assert.deepEqual(await request("POST", "/api/clients/1/notes", { date: "2027-01-04", text: "a".repeat(301) }), {
        status: 400, body: { error: "text must be at most 300 characters" },
    });
    const valid = await request("POST", "/api/clients/1/notes", { date: "2027-01-04", text: "a".repeat(300) });
    assert.equal(valid.status, 201);
    assert.equal(valid.body.text.length, 300);
});

test("client creation validates required name, phone, and email", async (t) => {
    const request = await startApp(t);
    for (const [body, error] of [
        [{ name: " ", phone: "555 0102", email: "meera@example.com" }, "name is required"],
        [{ name: "Meera Iyer", phone: " ", email: "meera@example.com" }, "phone is required"],
        [{ name: "Meera Iyer", phone: "555 0102", email: "meera" }, "email must be an email address"],
    ]) {
        assert.deepEqual(await request("POST", "/api/clients", body), { status: 400, body: { error } });
    }
});
