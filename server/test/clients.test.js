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
