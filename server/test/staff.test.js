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

test("staff can be partially updated and filtered by active status", async (t) => {
    const request = await startApp(t);
    const first = await request("POST", "/api/staff", { name: "Leena Das", title: "Barber" });
    const second = await request("POST", "/api/staff", { name: "Mika Chen", title: "Colorist" });

    assert.deepEqual((await request("PATCH", `/api/staff/${first.body.id}`, { name: "Leena Patel" })).body, {
        id: first.body.id, name: "Leena Patel", title: "Barber", active: true,
    });
    assert.deepEqual((await request("PATCH", `/api/staff/${first.body.id}`, { title: "Colorist" })).body, {
        id: first.body.id, name: "Leena Patel", title: "Colorist", active: true,
    });
    assert.deepEqual((await request("PATCH", `/api/staff/${first.body.id}`, { active: false })).body, {
        id: first.body.id, name: "Leena Patel", title: "Colorist", active: false,
    });
    assert.deepEqual((await request("GET", "/api/staff")).body, [second.body]);
    assert.deepEqual((await request("GET", "/api/staff?active=false")).body, [{
        ...first.body, name: "Leena Patel", title: "Colorist", active: false,
    }]);
    assert.deepEqual((await request("PATCH", `/api/staff/${first.body.id}`, { active: true })).body, {
        id: first.body.id, name: "Leena Patel", title: "Colorist", active: true,
    });
});

test("staff updates reject invalid and duplicate fields without changing data", async (t) => {
    const request = await startApp(t);
    const first = await request("POST", "/api/staff", { name: "Nia Chen", title: "Stylist" });
    await request("POST", "/api/staff", { name: "Leena Das", title: "Barber" });

    assert.deepEqual(await request("PATCH", `/api/staff/${first.body.id}`, { name: "" }), {
        status: 400, body: { error: "name is required" },
    });
    assert.deepEqual(await request("PATCH", `/api/staff/${first.body.id}`, { active: "no" }), {
        status: 400, body: { error: "active must be true or false" },
    });
    assert.deepEqual(await request("PATCH", `/api/staff/${first.body.id}`, { name: "Leena Das" }), {
        status: 409, body: { error: "Staff member already exists" },
    });
    assert.deepEqual((await request("GET", `/api/staff/${first.body.id}`)).body, first.body);
    assert.equal((await request("PATCH", `/api/staff/${first.body.id}`, { name: "Nia Patel" })).status, 200);
    assert.deepEqual(await request("PATCH", "/api/staff/3", { name: "New Name" }), {
        status: 404, body: { error: "Staff member not found" },
    });
});

test("staff names are unique regardless of case", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/staff", { name: "Asha Rao", title: "Stylist" })).status, 201);
    assert.deepEqual(await request("POST", "/api/staff", { name: "aSHA rAO", title: "Barber" }), {
        status: 409, body: { error: "Staff member already exists" },
    });
    assert.equal((await request("POST", "/api/staff", { name: "Mika Chen", title: "Colorist" })).status, 201);
});
