import { readdirSync } from "node:fs";

const defaultDirectory = new URL("./modules/", import.meta.url);

export function loadModules(directory = defaultDirectory) {
    const names = readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b));
    return Promise.all(names.map((name) => import(new URL(`${name}/index.js`, directory).href)));
}
