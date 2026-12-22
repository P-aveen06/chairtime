import { once } from "node:events";
import { createApp } from "./app.js";
import { openDatabase } from "./db.js";

export async function start({ port, databaseFile, staticDir }) {
    const db = openDatabase(databaseFile);
    const server = createApp({ db, staticDir }).listen(port);
    await once(server, "listening");
    return {
        port: server.address().port,
        close: async () => {
            await new Promise((resolve) => server.close(resolve));
            db.close();
        },
    };
}
