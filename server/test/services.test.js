import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("creates a service with an unarchived value", async (t) => {
    const request = await startApp(t);
    const result = await request("POST", "/api/services", { name: "Haircut", minutes: 45, priceCents: 3000 });
    assert.equal(result.status, 201);
    assert.equal(typeof result.body.id, "number");
    assert.deepEqual(result.body, { id: 1, name: "Haircut", minutes: 45, priceCents: 3000, archived: false });
});

test("lists services in case-insensitive name order, including an empty list", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/services")).body, []);
    for (const [name, minutes] of [["zebra", 30], ["alpha", 35], ["Beta", 40]]) {
        assert.equal((await request("POST", "/api/services", { name, minutes, priceCents: 1000 })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/services")).body.map(({ name }) => name), ["alpha", "Beta", "zebra"]);
});

test("looks up a service and reports missing and invalid ids", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/services", { name: "Trim", minutes: 30, priceCents: 2400 });
    assert.deepEqual((await request("GET", `/api/services/${created.body.id}`)).body, created.body);
    assert.deepEqual(await request("GET", "/api/services/999"), { status: 404, body: { error: "Service not found" } });
    assert.equal((await request("GET", "/api/services/nope")).status, 404);
});

test("validates required names and numeric inputs", async (t) => {
    const request = await startApp(t);
    for (const body of [{ minutes: 45, priceCents: 3000 }, { name: "   ", minutes: 45, priceCents: 3000 }]) {
        assert.deepEqual(await request("POST", "/api/services", body), { status: 400, body: { error: "name is required" } });
    }
    for (const [field, value, message] of [
        ["minutes", undefined, "minutes is required"],
        ["priceCents", undefined, "priceCents is required"],
        ["minutes", 0, "minutes must be at least 5"],
        ["minutes", 485, "minutes must be at most 480"],
        ["minutes", 47, "minutes must be a multiple of 5"],
        ["minutes", 45.5, "minutes must be a whole number"],
        ["priceCents", -1, "priceCents must be at least 0"],
        ["priceCents", 1.5, "priceCents must be a whole number"],
    ]) {
        const body = { name: "Test", minutes: 45, priceCents: 1000 };
        if (value === undefined) delete body[field]; else body[field] = value;
        assert.deepEqual(await request("POST", "/api/services", body), { status: 400, body: { error: message } });
    }
    for (const [minutes, priceCents] of [[5, 0], [480, 1000]]) {
        assert.equal((await request("POST", "/api/services", { name: "Boundary", minutes, priceCents })).status, 201);
    }
});
