import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("tip shares use hour-weighted cents and return saved people", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/tip-shares", {
        date: "2027-01-04", totalCents: 10000,
        people: [{ name: "Asha", hours: 6 }, { name: "Dev", hours: 4 }],
    });
    assert.equal(created.status, 201);
    assert.equal(typeof created.body.id, "number");
    assert.deepEqual(created.body, {
        id: 1, date: "2027-01-04", totalCents: 10000,
        people: [{ name: "Asha", hours: 6, shareCents: 6000 }, { name: "Dev", hours: 4, shareCents: 4000 }],
    });
});

test("tip shares distribute remainder cents in submitted order and conserve total", async (t) => {
    const request = await startApp(t);
    const result = await request("POST", "/api/tip-shares", {
        date: "2027-01-04", totalCents: 100,
        people: [{ name: "Asha", hours: 1 }, { name: "Dev", hours: 1 }, { name: "Asha", hours: 1 }],
    });
    assert.deepEqual(result.body.people.map(({ shareCents }) => shareCents), [34, 33, 33]);
    assert.equal(result.body.people.reduce((sum, person) => sum + person.shareCents, 0), result.body.totalCents);
});

test("tip shares validate inputs and accept both valid hour bounds", async (t) => {
    const request = await startApp(t);
    const base = { date: "2027-01-04", totalCents: 500 };
    for (const [body, error] of [
        [{ ...base, people: [{ name: "Asha", hours: 0 }] }, "hours must be at least 1"],
        [{ ...base, people: [{ name: "Asha", hours: 25 }] }, "hours must be at most 24"],
        [{ ...base, people: [{ name: "Asha", hours: 1.5 }] }, "hours must be a whole number"],
        [{ ...base }, "Add at least one person"],
        [{ ...base, people: [] }, "Add at least one person"],
        [{ ...base, people: [{ name: " ", hours: 1 }] }, "name is required"],
        [{ ...base, totalCents: 0, people: [{ name: "Asha", hours: 1 }] }, "totalCents must be at least 1"],
        [{ totalCents: 500, people: [{ name: "Asha", hours: 1 }] }, "date is required"],
        [{ ...base, date: "2027-02-30", people: [{ name: "Asha", hours: 1 }] }, "date must be a real date like 2027-01-31"],
    ]) {
        assert.deepEqual(await request("POST", "/api/tip-shares", body), { status: 400, body: { error } });
    }
    for (const hours of [1, 24]) {
        assert.equal((await request("POST", "/api/tip-shares", {
            ...base, people: [{ name: "Asha", hours }],
        })).status, 201);
    }
});

test("tip shares list empty then newest date and highest id first", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/tip-shares"), { status: 200, body: [] });
    for (const [date, name] of [["2027-01-03", "Asha"], ["2027-01-04", "Dev"], ["2027-01-04", "Asha"]]) {
        assert.equal((await request("POST", "/api/tip-shares", {
            date, totalCents: 10, people: [{ name, hours: 1 }],
        })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/tip-shares")).body.map(({ id, date }) => ({ id, date })), [
        { id: 3, date: "2027-01-04" }, { id: 2, date: "2027-01-04" }, { id: 1, date: "2027-01-03" },
    ]);
});
