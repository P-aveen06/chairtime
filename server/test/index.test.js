import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { withTempFolder } from "./support.js";

const entry = fileURLToPath(new URL("../src/index.js", import.meta.url));

function waitForPort(stream) {
    return new Promise((resolve) => {
        let output = "";
        stream.on("data", (chunk) => {
            output += chunk;
            const match = /Listening on port (\d+)/.exec(output);
            if (match) {
                resolve(Number(match[1]));
            }
        });
    });
}

async function startEntry(t, env, args = []) {
    const child = spawn(process.execPath, [entry, ...args], {
        env: { ...process.env, ...env },
        stdio: ["ignore", "pipe", "pipe"],
    });
    t.after(() => child.kill());
    const port = await waitForPort(child.stdout);
    return { child, base: `http://127.0.0.1:${port}` };
}

async function stopEntry(child, signal) {
    child.kill(signal);
    assert.deepEqual(await once(child, "exit"), [0, null]);
}

test("serves the API and exits cleanly on SIGTERM", { timeout: 15000 }, async (t) => {
    const { child, base } = await startEntry(t, { PORT: "0", DATABASE_FILE: "" });

    assert.deepEqual(await (await fetch(`${base}/api/health`)).json(), { status: "ok" });
    await stopEntry(child, "SIGTERM");
});

test("with --serve-web it still answers the API and keeps unknown API paths as 404", { timeout: 15000 }, async (t) => {
    const { child, base } = await startEntry(t, { PORT: "0", DATABASE_FILE: "" }, ["--serve-web"]);

    assert.deepEqual(await (await fetch(`${base}/api/health`)).json(), { status: "ok" });
    assert.equal((await fetch(`${base}/api/missing`)).status, 404);
    await stopEntry(child, "SIGTERM");
});

test("exits cleanly on SIGINT and opens the database file it is given", { timeout: 15000 }, async (t) => {
    await withTempFolder(t, "entry-", async (folder) => {
        const file = join(folder, "data.db");
        const { child, base } = await startEntry(t, { PORT: "0", DATABASE_FILE: file });

        assert.equal((await fetch(`${base}/api/health`)).status, 200);
        assert.equal(existsSync(file), true);
        await stopEntry(child, "SIGINT");
    });
});
