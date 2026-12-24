import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const leave = (person = "Asha Rao", firstDay = "2027-02-01", lastDay = "2027-02-05", reason = "Family visit") => ({ person, firstDay, lastDay, reason });

test("leave requests are created with inclusive days and listed by date then ID", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/leave"), { status: 200, body: [] });
    const created = await request("POST", "/api/leave", leave());
    assert.deepEqual(created, { status: 201, body: { id: 1, ...leave(), days: 5, status: "asked" } });
    assert.equal(typeof created.body.id, "number");
    await request("POST", "/api/leave", leave("Mira Chen", "2027-02-05", "2027-02-05", "Trip"));
    await request("POST", "/api/leave", leave("Lina Park", "2027-02-01", "2027-02-01", "Appointment"));
    await request("POST", "/api/leave", leave("Omar Ali", "2027-02-01", "2027-02-02", "Family visit"));
    const listed = await request("GET", "/api/leave");
    assert.deepEqual(listed.body.map(({ id }) => id), [1, 3, 4, 2]);
    assert.deepEqual(listed.body.slice(1).map(({ days }) => days), [1, 2, 1]);
});

test("leave requests validate required text and real dates", async (t) => {
    const request = await startApp(t);
    for (const [body, error] of [
        [leave(" "), "person is required"],
        [leave("Asha Rao", undefined, undefined, " "), "reason is required"],
        [leave("Asha Rao", "2027-02-30"), "firstDay must be a real date like 2027-01-31"],
        [leave("Asha Rao", "2027-02-01", "2027-02-30"), "lastDay must be a real date like 2027-01-31"],
        [leave("Asha Rao", "2027-02-05", "2027-02-01"), "lastDay must not be before firstDay"],
    ]) {
        assert.deepEqual(await request("POST", "/api/leave", body), { status: 400, body: { error } });
    }
    const oneDay = await request("POST", "/api/leave", leave("Valid Person", "2027-02-05", "2027-02-05", "Appointment"));
    assert.equal(oneDay.status, 201);
    assert.equal(oneDay.body.days, 1);
});

test("leave requests can be answered once with an allowed status", async (t) => {
    const request = await startApp(t);
    for (const status of ["approved", "declined"]) {
        const created = await request("POST", "/api/leave", leave(`Person ${status}`));
        assert.deepEqual(await request("POST", `/api/leave/${created.body.id}/answer`, { status }), {
            status: 200, body: { status },
        });
    }
    const invalid = await request("POST", "/api/leave/1/answer", { status: "pending" });
    assert.deepEqual(invalid, { status: 400, body: { error: "status must be one of approved, declined" } });
    assert.deepEqual(await request("POST", "/api/leave/1/answer", { status: "declined" }), {
        status: 409, body: { error: "Already answered" },
    });
    assert.deepEqual(await request("POST", "/api/leave/99999/answer", { status: "approved" }), {
        status: 404, body: { error: "Request not found" },
    });
});

test("away lists approved requests inclusively and alphabetically and validates date", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/leave/away?date=2027-02-03"), { status: 200, body: [] });
    for (const [person, firstDay, lastDay, status] of [
        ["Nora Vale", "2027-02-03", "2027-02-05", "approved"],
        ["Ari Bell", "2027-02-01", "2027-02-03", "approved"],
        ["Milo Gray", "2027-02-02", "2027-02-04", "approved"],
        ["Tess Rowan", "2027-02-03", "2027-02-04", "declined"],
    ]) {
        const created = await request("POST", "/api/leave", leave(person, firstDay, lastDay));
        await request("POST", `/api/leave/${created.body.id}/answer`, { status });
    }
    assert.deepEqual(await request("GET", "/api/leave/away?date=2027-02-03"), {
        status: 200, body: ["Ari Bell", "Milo Gray", "Nora Vale"],
    });
    for (const path of ["/api/leave/away", "/api/leave/away?date="]) {
        assert.deepEqual(await request("GET", path), { status: 400, body: { error: "date is required" } });
    }
    const invalid = await request("GET", "/api/leave/away?date=2027-02-30");
    assert.equal(invalid.status, 400);
    assert.ok(invalid.body.error);
    assert.deepEqual(await request("GET", "/api/leave/away?date=2027-02-03"), {
        status: 200, body: ["Ari Bell", "Milo Gray", "Nora Vale"],
    });
});

test("overlap conflicts ignore person case and include touching dates", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/leave", leave())).status, 201);
    assert.deepEqual(await request("POST", "/api/leave", leave("asha rao", "2027-02-05", "2027-02-07", "Another trip")), {
        status: 409, body: { error: "Already asked for these days" },
    });
    assert.equal((await request("POST", "/api/leave", leave("Asha Rao", "2027-02-06", "2027-02-08", "Later trip"))).status, 201);
    assert.equal((await request("POST", "/api/leave", leave("Mira Chen"))).status, 201);
});
