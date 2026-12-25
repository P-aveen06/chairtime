import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("loyalty cards can be created and listed in case-insensitive holder order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/loyalty-cards"), { status: 200, body: [] });
    for (const holder of ["tulip", "Beryl", "AMBER"]) {
        assert.equal((await request("POST", "/api/loyalty-cards", { holder })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/loyalty-cards")).body.map(({ holder }) => holder), ["AMBER", "Beryl", "tulip"]);
});

test("loyalty card creation validates holders and returns defaults", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/loyalty-cards", { holder: " " }), {
        status: 400, body: { error: "holder is required" },
    });
    const created = await request("POST", "/api/loyalty-cards", { holder: "Nia Solis" });
    assert.deepEqual(created, { status: 201, body: { id: 1, holder: "Nia Solis", stamps: 0, freeVisits: 0 } });
    assert.equal(typeof created.body.id, "number");
    assert.deepEqual(await request("POST", "/api/loyalty-cards", { holder: "nIA soLIS" }), {
        status: 409, body: { error: "Card already exists" },
    });
    assert.equal((await request("POST", "/api/loyalty-cards", { holder: "Soren Vale" })).status, 201);
});

test("loyalty cards can be stamped once per valid date", async (t) => {
    const request = await startApp(t);
    await request("POST", "/api/loyalty-cards", { holder: "Luma Dane" });
    assert.deepEqual(await request("POST", "/api/loyalty-cards/1/stamps", { date: "2027-01-04" }), {
        status: 201, body: { id: 1, holder: "Luma Dane", stamps: 1, freeVisits: 0 },
    });
    assert.deepEqual(await request("POST", "/api/loyalty-cards/1/stamps", { date: "2027-01-04" }), {
        status: 409, body: { error: "Already stamped on this date" },
    });
    assert.equal((await request("POST", "/api/loyalty-cards/1/stamps", { date: "2027-01-05" })).body.stamps, 2);
    for (const [body, error] of [
        [{}, "date is required"],
        [{ date: "2027-02-30" }, "date must be a real date like 2027-01-31"],
    ]) {
        assert.deepEqual(await request("POST", "/api/loyalty-cards/1/stamps", body), { status: 400, body: { error } });
    }
});

test("stamping a missing loyalty card returns not found", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/loyalty-cards/1/stamps", { date: "2027-01-04" }), {
        status: 404, body: { error: "Card not found" },
    });
    assert.equal((await request("POST", "/api/loyalty-cards/not-an-id/stamps", { date: "2027-01-04" })).status, 404);
});

async function createCardWithStamps(request, count) {
    const created = await request("POST", "/api/loyalty-cards", { holder: "Marlowe Finch" });
    for (let day = 1; day <= count; day += 1) {
        await request("POST", `/api/loyalty-cards/${created.body.id}/stamps`, { date: `2027-01-${String(day).padStart(2, "0")}` });
    }
    return created.body.id;
}

test("lists unused stamps and available free visits", async (t) => {
    const request = await startApp(t);
    await createCardWithStamps(request, 9);
    assert.deepEqual((await request("GET", "/api/loyalty-cards")).body[0], {
        id: 1, holder: "Marlowe Finch", stamps: 9, freeVisits: 0,
    });
    await request("POST", "/api/loyalty-cards/1/stamps", { date: "2027-01-10" });
    assert.deepEqual((await request("GET", "/api/loyalty-cards")).body[0], {
        id: 1, holder: "Marlowe Finch", stamps: 10, freeVisits: 1,
    });
});

test("redeems ten stamps without deleting stamp history", async (t) => {
    const request = await startApp(t);
    await createCardWithStamps(request, 10);
    assert.deepEqual(await request("POST", "/api/loyalty-cards/1/free-visits", { date: "2027-03-01" }), {
        status: 201, body: { id: 1, holder: "Marlowe Finch", stamps: 0, freeVisits: 0 },
    });
    const card = (await request("GET", "/api/loyalty-cards/1")).body;
    assert.equal(card.history.length, 11);
    assert.equal(card.history[0].kind, "free visit");
    assert.equal(card.history[1].kind, "stamp");
});

test("rejects redemption below ten stamps without changing the card", async (t) => {
    const request = await startApp(t);
    await createCardWithStamps(request, 9);
    assert.deepEqual(await request("POST", "/api/loyalty-cards/1/free-visits", { date: "2027-03-01" }), {
        status: 409, body: { error: "Not enough stamps" },
    });
    assert.deepEqual((await request("GET", "/api/loyalty-cards/1")).body, {
        id: 1, holder: "Marlowe Finch", stamps: 9, freeVisits: 0,
        history: Array.from({ length: 9 }, (_, index) => ({ date: `2027-01-${String(9 - index).padStart(2, "0")}`, kind: "stamp" })),
    });
});

test("validates redemption dates and missing cards", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/loyalty-cards/1/free-visits", { date: "2027-02-30" })).status, 400);
    assert.deepEqual(await request("POST", "/api/loyalty-cards/999/free-visits", { date: "2027-03-01" }), {
        status: 404, body: { error: "Card not found" },
    });
});

test("individual loyalty card history is newest first", async (t) => {
    const request = await startApp(t);
    await createCardWithStamps(request, 10);
    await request("POST", "/api/loyalty-cards/1/free-visits", { date: "2027-03-01" });
    const history = (await request("GET", "/api/loyalty-cards/1")).body.history;
    assert.deepEqual(history.map(({ date, kind }) => [date, kind]), [
        ["2027-03-01", "free visit"],
        ...Array.from({ length: 10 }, (_, index) => [`2027-01-${String(10 - index).padStart(2, "0")}`, "stamp"]),
    ]);
    assert.deepEqual(await request("GET", "/api/loyalty-cards/999"), { status: 404, body: { error: "Card not found" } });
});
