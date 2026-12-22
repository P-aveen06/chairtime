import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("GET /api/health reports that the API is up", async (t) => {
    const request = await startApp(t);

    assert.deepEqual(await request("GET", "/api/health"), { status: 200, body: { status: "ok" } });
});
