import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("staff can be created, listed in case-insensitive name order, and retrieved", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/staff"), { status: 200, body: [] });
    const created = await request("POST", "/api/staff", { name: "Asha Rao", title: "Stylist" });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { id: 1, name: "Asha Rao", title: "Stylist", active: true });
    assert.equal(typeof created.body.id, "number");
    assert.deepEqual(await request("GET", `/api/staff/${created.body.id}`), { status: 200, body: created.body });

    for (const [name, title] of [["zulu", "Stylist"], ["Bravo", "Colorist"], ["alpha", "Barber"]]) {
        assert.equal((await request("POST", "/api/staff", { name, title })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/staff")).body.map(({ name }) => name), ["alpha", "Asha Rao", "Bravo", "zulu"]);
});

test("staff detail reports a missing member", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/staff/1"), { status: 404, body: { error: "Staff member not found" } });
});

test("staff creation validates required name and title", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/staff", { name: "   ", title: "Stylist" }), {
        status: 400, body: { error: "name is required" },
    });
    assert.deepEqual(await request("POST", "/api/staff", { name: "Asha Rao", title: " " }), {
        status: 400, body: { error: "title is required" },
    });
    assert.equal((await request("POST", "/api/staff", { name: "Nia Chen", title: "Colorist" })).status, 201);
});

test("staff names are unique regardless of case", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/staff", { name: "Asha Rao", title: "Stylist" })).status, 201);
    assert.deepEqual(await request("POST", "/api/staff", { name: "aSHA rAO", title: "Barber" }), {
        status: 409, body: { error: "Staff member already exists" },
    });
    assert.equal((await request("POST", "/api/staff", { name: "Mika Chen", title: "Colorist" })).status, 201);
});
