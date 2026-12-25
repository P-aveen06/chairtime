import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const part = (shade, grams) => ({ shade, grams });

 test("formulas are created with ordered parts and total grams", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/formulas", {
        name: "Warm copper", parts: [part("7.4", 30), part("8.3", 10)],
    });
    assert.deepEqual(created, {
        status: 201,
        body: { id: 1, name: "Warm copper", parts: [part("7.4", 30), part("8.3", 10)], totalGrams: 40 },
    });
    assert.equal(typeof created.body.id, "number");
});

test("formula listing is empty initially and sorts names case-insensitively", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/formulas")).body, []);
    for (const [name, parts] of [
        ["zinc", [part("9.1", 2)]],
        ["Amber", [part("5.1", 1), part("6.2", 2)]],
        ["copper", [part("7.1", 3)]],
        ["Birch", [part("4.1", 4)]],
    ]) {
        assert.equal((await request("POST", "/api/formulas", { name, parts })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/formulas")).body.map(({ name, parts }) => ({ name, parts })), [
        { name: "Amber", parts: [part("5.1", 1), part("6.2", 2)] },
        { name: "Birch", parts: [part("4.1", 4)] },
        { name: "copper", parts: [part("7.1", 3)] },
        { name: "zinc", parts: [part("9.1", 2)] },
    ]);
});

test("formula fields, parts, and grams are validated", async (t) => {
    const request = await startApp(t);
    for (const [body, error] of [
        [{ name: "Missing parts" }, "Add at least one part"],
        [{ name: "Empty parts", parts: [] }, "Add at least one part"],
        [{ name: "   ", parts: [part("7.4", 1)] }, "name is required"],
        [{ name: "Blank shade", parts: [part("   ", 1)] }, "shade is required"],
        [{ name: "Zero grams", parts: [part("7.4", 0)] }, "grams must be at least 1"],
    ]) {
        assert.deepEqual(await request("POST", "/api/formulas", body), { status: 400, body: { error } });
    }
    const valid = await request("POST", "/api/formulas", { name: "One gram", parts: [part("7.4", 1)] });
    assert.equal(valid.status, 201);
    assert.equal(valid.body.totalGrams, 1);
});

test("formula names are unique regardless of case", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/formulas", { name: "Copper Mix", parts: [part("7.4", 30)] })).status, 201);
    assert.deepEqual(await request("POST", "/api/formulas", { name: "cOPPER mIX", parts: [part("8.3", 10)] }), {
        status: 409, body: { error: "Formula already exists" },
    });
    assert.equal((await request("POST", "/api/formulas", { name: "Copper Mix 2", parts: [part("8.3", 10)] })).status, 201);
});

test("formulas can be mixed proportionally with half grams rounded up without persistence", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/formulas", {
        name: "Mix test", parts: [part("shade-amber", 30), part("shade-indigo", 10)],
    });
    const id = created.body.id;

    assert.deepEqual(await request("GET", `/api/formulas/${id}/mix?grams=60`), {
        status: 200,
        body: { name: "Mix test", parts: [part("shade-amber", 45), part("shade-indigo", 15)], totalGrams: 60 },
    });
    assert.deepEqual(await request("GET", `/api/formulas/${id}/mix?grams=50`), {
        status: 200,
        body: { name: "Mix test", parts: [part("shade-amber", 38), part("shade-indigo", 13)], totalGrams: 51 },
    });
    assert.equal((await request("GET", `/api/formulas/${id}/mix?grams=1`)).status, 200);
    assert.equal((await request("GET", `/api/formulas/${id}/mix?grams=1000`)).status, 200);
    assert.deepEqual((await request("GET", "/api/formulas")).body, [{
        id, name: "Mix test", parts: [part("shade-amber", 30), part("shade-indigo", 10)], totalGrams: 40,
    }]);
});

test("mix grams are validated and missing formulas return 404", async (t) => {
    const request = await startApp(t);
    const id = (await request("POST", "/api/formulas", {
        name: "Mix validation", parts: [part("shade-amber", 30), part("shade-indigo", 10)],
    })).body.id;
    for (const [query, error] of [
        ["?grams=0", "grams must be at least 1"],
        ["?grams=1001", "grams must be at most 1000"],
        ["", "grams is required"],
        ["?grams=2.5", "grams must be a whole number"],
    ]) {
        assert.deepEqual(await request("GET", `/api/formulas/${id}/mix${query}`), {
            status: 400, body: { error },
        });
    }

    const deletedId = (await request("POST", "/api/formulas", {
        name: "Deleted mix", parts: [part("shade-amber", 1)],
    })).body.id;
    assert.equal((await request("DELETE", `/api/formulas/${deletedId}`)).status, 204);
    assert.deepEqual(await request("GET", `/api/formulas/${deletedId}/mix?grams=60`), {
        status: 404, body: { error: "Formula not found" },
    });
});

test("formulas can be deleted and missing formulas return 404", async (t) => {
    const request = await startApp(t);
    const id = (await request("POST", "/api/formulas", { name: "Delete me", parts: [part("7.4", 30)] })).body.id;
    assert.deepEqual(await request("DELETE", `/api/formulas/${id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", `/api/formulas/${id}`), { status: 404, body: { error: "Formula not found" } });
});
