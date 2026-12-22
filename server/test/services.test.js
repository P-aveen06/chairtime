import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("services can be created, listed in case-insensitive name order, and retrieved", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/services"), { status: 200, body: [] });

    const created = await request("POST", "/api/services", { name: "Haircut", minutes: 45, priceCents: 3000 });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { id: 1, name: "Haircut", minutes: 45, priceCents: 3000, archived: false });
    assert.equal(typeof created.body.id, "number");
    assert.deepEqual(await request("GET", `/api/services/${created.body.id}`), { status: 200, body: created.body });

    await request("POST", "/api/services", { name: "QUARTZ", minutes: 30, priceCents: 1000 });
    await request("POST", "/api/services", { name: "Birch", minutes: 30, priceCents: 1000 });
    await request("POST", "/api/services", { name: "maple", minutes: 30, priceCents: 1000 });
    const list = await request("GET", "/api/services");
    assert.deepEqual(list.body.map(({ name }) => name), ["Birch", "Haircut", "maple", "QUARTZ"]);
});

test("service detail reports a missing service", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/services/1"), { status: 404, body: { error: "Service not found" } });
});

test("service creation validates required name and nonnegative price", async (t) => {
    const request = await startApp(t);
    for (const body of [
        { minutes: 45, priceCents: 3000 },
        { name: "   ", minutes: 45, priceCents: 3000 },
    ]) {
        assert.deepEqual(await request("POST", "/api/services", body), { status: 400, body: { error: "name is required" } });
    }
    assert.deepEqual(await request("POST", "/api/services", { name: "Hem", minutes: 45, priceCents: -1 }), {
        status: 400, body: { error: "priceCents must be at least 0" },
    });
    assert.equal((await request("POST", "/api/services", { name: "Free", minutes: 45, priceCents: 0 })).status, 201);
});

test("service creation validates duration bounds, whole numbers, and five-minute increments", async (t) => {
    const request = await startApp(t);
    for (const minutes of [5, 480]) {
        assert.equal((await request("POST", "/api/services", { name: `Duration ${minutes}`, minutes, priceCents: 100 })).status, 201);
    }
    for (const [minutes, message] of [
        [0, "minutes must be at least 5"],
        [485, "minutes must be at most 480"],
        [47, "minutes must be a multiple of 5"],
        [45.5, "minutes must be a whole number"],
    ]) {
        assert.deepEqual(await request("POST", "/api/services", { name: "Duration", minutes, priceCents: 100 }), {
            status: 400, body: { error: message },
        });
    }
});

test("services can be updated, archived, restored, and filtered", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/services", { name: "Wash", minutes: 30, priceCents: 1200 });
    const id = created.body.id;
    let current = created.body;
    for (const [field, value] of [["name", "Updated Wash"], ["minutes", 45], ["priceCents", 1500], ["archived", true], ["archived", false]]) {
        const result = await request("PATCH", `/api/services/${id}`, { [field]: value });
        assert.equal(result.status, 200);
        current = { ...current, [field]: value };
        assert.deepEqual(result.body, current);
        assert.deepEqual((await request("GET", `/api/services/${id}`)).body, current);
    }
    const second = await request("POST", "/api/services", { name: "Other", minutes: 30, priceCents: 1000 });
    await request("PATCH", `/api/services/${second.body.id}`, { archived: true });
    assert.deepEqual((await request("GET", "/api/services")).body.map(({ name }) => name), ["Updated Wash"]);
    assert.deepEqual((await request("GET", "/api/services?archived=true")).body.map(({ name, archived }) => ({ name, archived })), [{ name: "Other", archived: true }]);
});

test("service names are unique regardless of case, including archived services", async (t) => {
    const request = await startApp(t);
    const first = await request("POST", "/api/services", { name: "Color Service", minutes: 30, priceCents: 1000 });
    const target = await request("POST", "/api/services", { name: "Another", minutes: 45, priceCents: 1500 });
    const duplicate = { error: "Service already exists" };
    assert.deepEqual(await request("POST", "/api/services", { name: "cOlOr sErViCe", minutes: 30, priceCents: 1000 }), { status: 409, body: duplicate });
    assert.deepEqual(await request("PATCH", `/api/services/${target.body.id}`, { name: "COLOR SERVICE" }), { status: 409, body: duplicate });
    await request("PATCH", `/api/services/${first.body.id}`, { archived: true });
    assert.deepEqual(await request("POST", "/api/services", { name: "color service", minutes: 30, priceCents: 1000 }), { status: 409, body: duplicate });
    assert.deepEqual(await request("PATCH", `/api/services/${target.body.id}`, { name: "Color Service" }), { status: 409, body: duplicate });
    assert.equal((await request("POST", "/api/services", { name: "Unique", minutes: 30, priceCents: 1000 })).status, 201);
});

test("invalid service updates and missing services leave data unchanged", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/services", { name: "Original Service", minutes: 30, priceCents: 1000 });
    const unchanged = created.body;
    assert.deepEqual(await request("PATCH", `/api/services/${created.body.id}`, { name: "" }), { status: 400, body: { error: "name is required" } });
    assert.deepEqual(await request("PATCH", `/api/services/${created.body.id}`, { archived: "yes" }), { status: 400, body: { error: "archived must be true or false" } });
    assert.deepEqual((await request("GET", `/api/services/${created.body.id}`)).body, unchanged);
    assert.deepEqual(await request("PATCH", "/api/services/99", { name: "Original Service" }), { status: 404, body: { error: "Service not found" } });
});
