import { fileURLToPath } from "node:url";
import { start } from "./start.js";

const staticDir = process.argv.includes("--serve-web")
    ? fileURLToPath(new URL("../../web/dist/", import.meta.url))
    : undefined;

const app = await start({
    port: Number(process.env.PORT || 3000),
    databaseFile: process.env.DATABASE_FILE || ":memory:",
    staticDir,
});
console.log(`Listening on port ${app.port}`);

for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => app.close());
}
