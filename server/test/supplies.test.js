import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const supply = (name, amount = 6, lowest = 2) => ({ name, unit: "bottle", amount, lowest });

test("supplies are created with numeric ids and calculated low status", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/supplies", supply("Shampoo"));
    assert.deepEqual(created, { status: 201, body: { id: 1, name: "Shampoo", unit: "bottle", amount: 6, lowest: 2, low: false } });
    assert.equal(typeof created.body.id, "number");
    for (const [name, amount, lowest, low] of [["Below", 1, 2, true], ["At", 2, 2, true], ["Above", 3, 2, false]]) {
        assert.equal((await request("POST", "/api/supplies", supply(name, amount, lowest))).body.low, low);
    }
});

test("supplies list empty, ordered case-insensitively, and filter low entries", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/supplies")).body, []);
    assert.deepEqual((await request("GET", "/api/supplies?low=true")).body, []);
    for (const [name, amount, lowest] of [["zULu", 5, 2], ["bRavo", 2, 2], ["Alpha", 0, 1]]) {
        assert.equal((await request("POST", "/api/supplies", supply(name, amount, lowest))).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/supplies")).body.map(({ name, low }) => ({ name, low })), [
        { name: "Alpha", low: true }, { name: "bRavo", low: true }, { name: "zULu", low: false },
    ]);
    assert.deepEqual((await request("GET", "/api/supplies?low=true")).body.map(({ name }) => name), ["Alpha", "bRavo"]);
});

test("supply fields are validated and zero amount is accepted", async (t) => {
    const request = await startApp(t);
    for (const [body, error] of [
        [supply("   "), "name is required"],
        [{ ...supply("Conditioner"), unit: " " }, "unit is required"],
        [supply("Conditioner", -1), "amount must be at least 0"],
    ]) {
        assert.deepEqual(await request("POST", "/api/supplies", body), { status: 400, body: { error } });
    }
    const valid = await request("POST", "/api/supplies", supply("Conditioner", 0));
    assert.equal(valid.status, 201);
    assert.equal(valid.body.amount, 0);
});

test("supply names are unique regardless of case", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/supplies", supply("Shampoo"))).status, 201);
    assert.deepEqual(await request("POST", "/api/supplies", { ...supply("sHAMPOO", 3, 1), unit: "pack" }), {
        status: 409, body: { error: "Supply already exists" },
    });
});
