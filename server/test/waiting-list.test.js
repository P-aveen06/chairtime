import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const entry = (name, phone, wants, askedOn) => ({ name, phone, wants, askedOn });

test("waiting list returns an empty list and creates entries with numeric IDs and waiting status", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/waiting-list"), { status: 200, body: [] });
    const body = entry("Dev Shah", "555 0144", "Haircut", "2027-01-04");
    const created = await request("POST", "/api/waiting-list", body);
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { id: 1, ...body, status: "waiting" });
    assert.equal(typeof created.body.id, "number");
});

test("waiting list orders entries by askedOn then ID", async (t) => {
    const request = await startApp(t);
    for (const body of [
        entry("Late Entry", "555 0201", "Color", "2027-01-05"),
        entry("Early First", "555 0202", "Trim", "2027-01-04"),
        entry("Early Second", "555 0203", "Style", "2027-01-04"),
    ]) {
        assert.equal((await request("POST", "/api/waiting-list", body)).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/waiting-list")).body.map(({ id }) => id), [2, 3, 1]);
});

test("waiting list validates required fields and real dates", async (t) => {
    const request = await startApp(t);
    const base = entry("Rae North", "555 0301", "Cut", "2027-01-04");
    for (const [field, error] of [["name", "name is required"], ["phone", "phone is required"], ["wants", "wants is required"]]) {
        assert.deepEqual(await request("POST", "/api/waiting-list", { ...base, [field]: " " }), { status: 400, body: { error } });
    }
    assert.deepEqual(await request("POST", "/api/waiting-list", { ...base, askedOn: "2027-02-30" }), {
        status: 400, body: { error: "askedOn must be a real date like 2027-01-31" },
    });
    assert.equal((await request("POST", "/api/waiting-list", base)).status, 201);
});

test("waiting list filters by status and allows only the specified transitions", async (t) => {
    const request = await startApp(t);
    const waiting = await request("POST", "/api/waiting-list", entry("Mina Reed", "555 0501", "Trim", "2027-01-04"));
    const offered = await request("POST", "/api/waiting-list", entry("Noah Lane", "555 0502", "Color", "2027-01-05"));
    assert.equal((await request("POST", `/api/waiting-list/${waiting.body.id}/status`, { status: "offered" })).body.status, "offered");
    assert.equal((await request("POST", `/api/waiting-list/${waiting.body.id}/status`, { status: "waiting" })).body.status, "waiting");
    assert.equal((await request("POST", `/api/waiting-list/${offered.body.id}/status`, { status: "offered" })).body.status, "offered");
    assert.equal((await request("POST", `/api/waiting-list/${offered.body.id}/status`, { status: "booked" })).body.status, "booked");
    assert.deepEqual((await request("GET", "/api/waiting-list?status=booked")).body.map(({ name }) => name), ["Noah Lane"]);
    assert.deepEqual((await request("GET", "/api/waiting-list")).body.map(({ name }) => name), ["Mina Reed"]);
});

test("waiting list rejects invalid and disallowed status changes and missing entries", async (t) => {
    const request = await startApp(t);
    const create = async (name) => (await request("POST", "/api/waiting-list", entry(name, `555 ${name}`, "Trim", "2027-01-04"))).body;
    const waiting = await create("Ari");
    assert.deepEqual(await request("POST", `/api/waiting-list/${waiting.id}/status`, { status: "waiting" }), {
        status: 409, body: { error: "Status change not allowed: waiting to waiting" },
    });
    assert.deepEqual(await request("POST", `/api/waiting-list/${waiting.id}/status`, { status: "paused" }), {
        status: 400, body: { error: "status must be one of waiting, offered, booked" },
    });
    const offered = await create("Bo");
    await request("POST", `/api/waiting-list/${offered.id}/status`, { status: "offered" });
    assert.equal((await request("POST", `/api/waiting-list/${offered.id}/status`, { status: "offered" })).status, 409);
    const booked = await create("Cam");
    await request("POST", `/api/waiting-list/${booked.id}/status`, { status: "offered" });
    await request("POST", `/api/waiting-list/${booked.id}/status`, { status: "booked" });
    for (const status of ["waiting", "offered", "booked"]) {
        assert.equal((await request("POST", `/api/waiting-list/${booked.id}/status`, { status })).status, 409);
    }
    assert.deepEqual(await request("POST", "/api/waiting-list/999/status", { status: "offered" }), {
        status: 404, body: { error: "Entry not found" },
    });
});

test("waiting-list duplicate phones ignore spaces but distinct phones succeed", async (t) => {
    const request = await startApp(t);
    const base = entry("Nia West", "555 0401", "Cut", "2027-01-04");
    assert.equal((await request("POST", "/api/waiting-list", base)).status, 201);
    assert.deepEqual(await request("POST", "/api/waiting-list", { ...base, phone: "5550401" }), {
        status: 409, body: { error: "Already on the waiting list" },
    });
    assert.equal((await request("POST", "/api/waiting-list", { ...base, name: "Uma Lake", phone: "555 0402", wants: "Color" })).status, 201);
});
