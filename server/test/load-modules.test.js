import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { loadModules } from "../src/load-modules.js";
import { withTempFolder } from "./support.js";

test("loads the module folders in sorted order and skips files", async (t) => {
    await withTempFolder(t, "modules-", async (directory) => {
        for (const name of ["zeta", "alpha", "mid"]) {
            await mkdir(join(directory, name));
            await writeFile(join(directory, name, "index.js"), `export const name = "${name}";`);
        }
        await writeFile(join(directory, "README.md"), "not a module");

        const modules = await loadModules(pathToFileURL(`${directory}/`));

        assert.deepEqual(
            modules.map((feature) => feature.name),
            ["alpha", "mid", "zeta"],
        );
    });
});

test("loads every module folder from the default folder", async () => {
    const folders = readdirSync(new URL("../src/modules/", import.meta.url), { withFileTypes: true }).filter((entry) =>
        entry.isDirectory(),
    );

    const modules = await loadModules();

    assert.equal(modules.length, folders.length);
    assert.ok(modules.every((feature) => typeof feature.routes === "function"));
});
