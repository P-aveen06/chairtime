import assert from "node:assert/strict";
import test from "node:test";
import { start } from "../src/start.js";

test("starts on the requested port and closes the server", async () => {
    const app = await start({ port: 0, databaseFile: ":memory:" });
    const url = `http://127.0.0.1:${app.port}/api/health`;

    assert.ok(app.port > 0);
    assert.equal((await fetch(url)).status, 200);

    await app.close();
    await assert.rejects(fetch(url));
});
