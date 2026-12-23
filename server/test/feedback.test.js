import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const feedback = (score = 3, date = "2027-01-04", comment) => ({ date, score, ...(comment === undefined ? {} : { comment }) });

test("feedback can be created with and without a comment and listed newest first", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/feedback"), { status: 200, body: [] });
    const first = await request("POST", "/api/feedback", feedback(5, "2027-01-04", "Lovely cut"));
    assert.deepEqual(first, { status: 201, body: { id: 1, date: "2027-01-04", score: 5, comment: "Lovely cut" } });
    assert.equal(typeof first.body.id, "number");
    assert.deepEqual((await request("POST", "/api/feedback", feedback(5))).body, { id: 2, date: "2027-01-04", score: 5, comment: null });
    await request("POST", "/api/feedback", feedback(3, "2027-01-03", "Earlier"));
    await request("POST", "/api/feedback", feedback(4, "2027-01-05", "Same date, lower ID"));
    await request("POST", "/api/feedback", feedback(5, "2027-01-05", "Same date, higher ID"));
    assert.deepEqual((await request("GET", "/api/feedback")).body.map(({ id }) => id), [5, 4, 2, 1, 3]);
});

test("feedback validates date, score bounds and comment length", async (t) => {
    const request = await startApp(t);
    for (const [body, error] of [
        [{ score: 3 }, "date is required"],
        [{ date: "2027-02-30", score: 3 }, "date must be a real date like 2027-01-31"],
        [feedback(0), "score must be at least 1"],
        [feedback(6), "score must be at most 5"],
        [feedback(4.5), "score must be a whole number"],
    ]) {
        assert.deepEqual(await request("POST", "/api/feedback", body), { status: 400, body: { error } });
    }
    for (const score of [1, 3, 5]) {
        assert.equal((await request("POST", "/api/feedback", feedback(score))).status, 201);
    }
    assert.deepEqual(await request("POST", "/api/feedback", feedback(4, "2027-01-04", "a".repeat(501))), {
        status: 400, body: { error: "comment must be at most 500 characters" },
    });
    const saved = await request("POST", "/api/feedback", feedback(4, "2027-01-04", "a".repeat(500)));
    assert.equal(saved.status, 201);
    assert.equal(saved.body.comment.length, 500);
});

test("feedback summary aggregates scores and handles empty results", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/feedback/summary")).body, {
        count: 0, average: null,
        scores: [5, 4, 3, 2, 1].map((score) => ({ score, count: 0 })),
    });
    for (const score of [5, 4, 4, 2, 1]) {
        await request("POST", "/api/feedback", feedback(score));
    }
    assert.deepEqual((await request("GET", "/api/feedback/summary")).body, {
        count: 5, average: 3.2,
        scores: [{ score: 5, count: 1 }, { score: 4, count: 2 }, { score: 3, count: 0 }, { score: 2, count: 1 }, { score: 1, count: 1 }],
    });
});

test("feedback summary filters inclusively and accepts independent optional bounds", async (t) => {
    const request = await startApp(t);
    for (const [date, score] of [["2026-12-31", 1], ["2027-01-01", 5], ["2027-01-31", 4], ["2027-02-01", 1]]) {
        await request("POST", "/api/feedback", feedback(score, date));
    }
    assert.equal((await request("GET", "/api/feedback/summary?from=2027-01-01&to=2027-01-31")).body.count, 2);
    assert.equal((await request("GET", "/api/feedback/summary?from=2027-01-31")).body.count, 2);
    assert.equal((await request("GET", "/api/feedback/summary?to=2027-01-01")).body.count, 2);
    assert.equal((await request("GET", "/api/feedback/summary")).body.count, 4);
});

test("feedback summary rejects invalid from and to dates", async (t) => {
    const request = await startApp(t);
    for (const query of ["from=2027-02-30", "to=2027-02-30"]) {
        const result = await request("GET", `/api/feedback/summary?${query}`);
        assert.equal(result.status, 400);
        assert.equal(typeof result.body.error, "string");
    }
});

test("feedback can be deleted and missing feedback returns 404", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/feedback", feedback());
    assert.deepEqual(await request("DELETE", `/api/feedback/${created.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", `/api/feedback/${created.body.id}`), { status: 404, body: { error: "Feedback not found" } });
    assert.deepEqual(await request("DELETE", "/api/feedback/not-an-id"), { status: 404, body: { error: "Not found" } });
});
