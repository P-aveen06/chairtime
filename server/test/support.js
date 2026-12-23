import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/db.js";

function encodeBody(body) {
    if (body === undefined) {
        return undefined;
    }
    return typeof body === "string" ? body : JSON.stringify(body);
}

function decodeBody(text, response) {
    return response.headers.get("content-type")?.includes("application/json") ? JSON.parse(text) : text;
}

export async function startApp(t, options = {}) {
    const db = openDatabase(":memory:");
    const server = createApp({ db, log: () => {}, ...options }).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(async () => {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        db.close();
    });
    const { port } = server.address();

    const request = async function request(method, path, body) {
        const response = await fetch(`http://127.0.0.1:${port}${path}`, {
            method,
            headers: body === undefined ? {} : { "content-type": "application/json" },
            body: encodeBody(body),
        });
        const text = await response.text();
        return { status: response.status, body: text === "" ? undefined : decodeBody(text, response) };
    };
    request.db = db;
    return request;
}

// Runs `use` with a new folder in the system temp dir, and deletes the folder when the test ends.
// Add any close hook for a database or server inside `use`: the removal is registered last, and
// node:test runs after hooks in the order they were added, so the folder goes after those closes.
export async function withTempFolder(t, prefix, use) {
    const folder = await mkdtemp(join(tmpdir(), prefix));
    try {
        return await use(folder);
    } finally {
        t.after(() => rm(folder, { recursive: true, force: true }));
    }
}
