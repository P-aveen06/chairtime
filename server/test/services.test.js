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
