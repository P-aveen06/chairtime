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

test("supply changes update stock and return newest-first history", async (t) => {
    const request = await startApp(t);
    const supplyId = (await request("POST", "/api/supplies", supply("Olive wash"))).body.id;
    assert.deepEqual((await request("GET", `/api/supplies/${supplyId}/changes`)).body, []);
    const used = await request("POST", `/api/supplies/${supplyId}/changes`, { change: -2, date: "2027-01-04" });
    assert.deepEqual(used, { status: 201, body: { id: 1, change: -2, date: "2027-01-04", amount: 4 } });
    assert.equal(typeof used.body.id, "number");
    assert.deepEqual(await request("POST", `/api/supplies/${supplyId}/changes`, { change: 1, date: "2027-01-04" }), {
        status: 201, body: { id: 2, change: 1, date: "2027-01-04", amount: 5 },
    });
    assert.deepEqual((await request("GET", `/api/supplies/${supplyId}/changes`)).body, [
        { id: 2, change: 1, date: "2027-01-04", amount: 5 },
        { id: 1, change: -2, date: "2027-01-04", amount: 4 },
    ]);
});

test("supply change boundaries reject zero and overdraw without recording", async (t) => {
    const request = await startApp(t);
    const supplyId = (await request("POST", "/api/supplies", supply("Boundary"))).body.id;
    assert.deepEqual(await request("POST", `/api/supplies/${supplyId}/changes`, { change: -6, date: "2027-01-04" }), {
        status: 201, body: { id: 1, change: -6, date: "2027-01-04", amount: 0 },
    });
    assert.deepEqual(await request("POST", `/api/supplies/${supplyId}/changes`, { change: -1, date: "2027-01-04" }), {
        status: 409, body: { error: "Not that many left" },
    });
    assert.deepEqual(await request("POST", `/api/supplies/${supplyId}/changes`, { change: 0, date: "2027-01-04" }), {
        status: 400, body: { error: "change must not be 0" },
    });
    assert.equal((await request("GET", "/api/supplies")).body[0].amount, 0);
    assert.deepEqual((await request("GET", `/api/supplies/${supplyId}/changes`)).body, [
        { id: 1, change: -6, date: "2027-01-04", amount: 0 },
    ]);
});

test("supply change inputs are validated and nonexistent supplies return 404", async (t) => {
    const request = await startApp(t);
    const supplyId = (await request("POST", "/api/supplies", supply("Validation"))).body.id;
    for (const [body, error] of [
        [{ date: "2027-01-04" }, "change is required"],
        [{ change: 1 }, "date is required"],
        [{ change: 1.5, date: "2027-01-04" }, "change must be a whole number"],
        [{ change: 1, date: "2027-02-30" }, "date must be a real date like 2027-01-31"],
    ]) {
        assert.deepEqual(await request("POST", `/api/supplies/${supplyId}/changes`, body), { status: 400, body: { error } });
    }
    const missing = 999;
    assert.deepEqual(await request("POST", `/api/supplies/${missing}/changes`, { change: -1, date: "2027-01-04" }), { status: 404, body: { error: "Supply not found" } });
    assert.deepEqual(await request("GET", `/api/supplies/${missing}/changes`), { status: 404, body: { error: "Supply not found" } });
    assert.deepEqual(await request("DELETE", `/api/supplies/${missing}`), { status: 404, body: { error: "Supply not found" } });
});

test("deleting a supply removes stored change history", async (t) => {
    const request = await startApp(t);
    const supplyId = (await request("POST", "/api/supplies", supply("Delete me"))).body.id;
    await request("POST", `/api/supplies/${supplyId}/changes`, { change: -1, date: "2027-01-04" });
    assert.equal((await request("DELETE", `/api/supplies/${supplyId}`)).status, 204);
    assert.equal(request.db.prepare("SELECT COUNT(*) AS count FROM supply_changes WHERE supplyId = ?").get(supplyId).count, 0);
    assert.deepEqual(await request("GET", `/api/supplies/${supplyId}/changes`), { status: 404, body: { error: "Supply not found" } });
});

test("supply names are unique regardless of case", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/supplies", supply("Shampoo"))).status, 201);
    assert.deepEqual(await request("POST", "/api/supplies", { ...supply("sHAMPOO", 3, 1), unit: "pack" }), {
        status: 409, body: { error: "Supply already exists" },
    });
});
