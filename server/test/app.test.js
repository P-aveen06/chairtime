import assert from "node:assert/strict";
import test from "node:test";
import { badRequest } from "../src/shared/errors.js";
import { startApp } from "./support.js";

const notesModule = {
    tables: "CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)",
};

test("creates every module's tables before any route is registered", async (t) => {
    const reader = {
        routes(api, db) {
            api.get("/notes", (_request, response) => {
                response.json(db.prepare("SELECT text FROM notes").all());
            });
        },
    };
    const schema = { ...notesModule, routes() {} };
    const request = await startApp(t, { modules: [reader, schema] });

    assert.deepEqual(await request("GET", "/api/notes"), { status: 200, body: [] });
});

test("lets a route send a client error with its own message", async (t) => {
    const failing = {
        routes(api) {
            api.post("/fail", () => {
                throw badRequest("Nothing to save");
            });
        },
    };
    const request = await startApp(t, { modules: [failing] });

    assert.deepEqual(await request("POST", "/api/fail", {}), {
        status: 400,
        body: { error: "Nothing to save" },
    });
});

test("answers an unknown /api path with a JSON 404", async (t) => {
    const request = await startApp(t);

    assert.deepEqual(await request("GET", "/api/nothing-here"), {
        status: 404,
        body: { error: "Not found" },
    });
});

test("answers malformed JSON with a 400 that names the problem", async (t) => {
    const request = await startApp(t);

    assert.deepEqual(await request("POST", "/api/health", '{"name": '), {
        status: 400,
        body: { error: "Malformed JSON" },
    });
});

test("hides the details of an unexpected error and logs them", async (t) => {
    const logged = [];
    const broken = {
        routes(api) {
            api.get("/broken", () => {
                throw new Error("database exploded");
            });
        },
    };
    const request = await startApp(t, { modules: [broken], log: (error) => logged.push(error.message) });

    assert.deepEqual(await request("GET", "/api/broken"), {
        status: 500,
        body: { error: "Internal server error" },
    });
    assert.deepEqual(logged, ["database exploded"]);
});

test("passes an error on when the reply has already started", async (t) => {
    t.mock.method(console, "error", () => {});
    const partial = {
        routes(api) {
            api.get("/partial", (_request, response) => {
                response.write("part");
                throw new Error("too late");
            });
        },
    };
    const request = await startApp(t, { modules: [partial] });

    await assert.rejects(request("GET", "/api/partial"));
});

test("answers a path outside /api with a JSON 404 when there is no web build", async (t) => {
    const request = await startApp(t);

    assert.deepEqual(await request("GET", "/products"), { status: 404, body: { error: "Not found" } });
});
