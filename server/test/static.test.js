import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { startApp, withTempFolder } from "./support.js";

async function writeWebBuild(directory, { withIndex = true } = {}) {
    await mkdir(join(directory, "assets"), { recursive: true });
    if (withIndex) {
        await writeFile(join(directory, "index.html"), "<main>Built app</main>");
    }
    await writeFile(join(directory, "assets", "app.js"), "console.log('app');");
    return directory;
}

// Starts the app on a web build in a new temp folder, which is deleted when the test ends.
function startWithBuild(t, options) {
    return withTempFolder(t, "web-build-", async (folder) =>
        startApp(t, { staticDir: await writeWebBuild(folder, options) }),
    );
}

test("serves index.html for the home page and for reloaded app paths", async (t) => {
    const request = await startWithBuild(t);

    assert.deepEqual(await request("GET", "/"), { status: 200, body: "<main>Built app</main>" });
    assert.deepEqual(await request("GET", "/products/1"), { status: 200, body: "<main>Built app</main>" });
    assert.deepEqual(await request("GET", "/products/1/"), { status: 200, body: "<main>Built app</main>" });
});

test("serves files from the web build as they are", async (t) => {
    const request = await startWithBuild(t);

    assert.deepEqual(await request("GET", "/assets/app.js"), { status: 200, body: "console.log('app');" });
});

test("keeps a missing file with an extension as a 404", async (t) => {
    const request = await startWithBuild(t);

    assert.deepEqual(await request("GET", "/assets/nope.js"), { status: 404, body: { error: "Not found" } });
});

test("keeps unknown /api paths as JSON 404 even when a web build exists", async (t) => {
    const request = await startWithBuild(t);

    assert.deepEqual(await request("GET", "/api/products"), { status: 404, body: { error: "Not found" } });
    assert.deepEqual(await request("GET", "/api"), { status: 404, body: { error: "Not found" } });
});

test("does not answer other methods with the app page", async (t) => {
    const request = await startWithBuild(t);

    assert.deepEqual(await request("POST", "/products/1", {}), { status: 404, body: { error: "Not found" } });
});

test("answers with a JSON 404 when the build has no index.html", async (t) => {
    const request = await startWithBuild(t, { withIndex: false });

    assert.deepEqual(await request("GET", "/products"), { status: 404, body: { error: "Not found" } });
});

test("serves index.html and files when the build sits in a folder whose parent name starts with a dot", async (t) => {
    const request = await withTempFolder(t, ".parent-", async (parent) =>
        startApp(t, { staticDir: await writeWebBuild(join(parent, "web-build")) }),
    );

    assert.deepEqual(await request("GET", "/products/1"), { status: 200, body: "<main>Built app</main>" });
    assert.deepEqual(await request("GET", "/assets/app.js"), { status: 200, body: "console.log('app');" });
});
