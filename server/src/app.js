import { extname } from "node:path";
import express from "express";
import { loadModules } from "./load-modules.js";
import { notFound } from "./shared/errors.js";

const defaultModules = await loadModules();

function sendNotFound(_request, response) {
    response.status(404).json({ error: "Not found" });
}

function isClientError(error) {
    return Number.isInteger(error.status) && error.status >= 400 && error.status < 500;
}

function errorHandler(log) {
    return (error, _request, response, next) => {
        if (response.headersSent) {
            return next(error);
        }
        if (isClientError(error)) {
            const message = error.type === "entity.parse.failed" ? "Malformed JSON" : error.message;
            return response.status(error.status).json({ error: message });
        }
        log(error);
        return response.status(500).json({ error: "Internal server error" });
    };
}

function serveWeb(app, staticDir) {
    app.use(express.static(staticDir));
    app.get("/{*path}", (request, response, next) => {
        if (extname(request.path) !== "") {
            return next();
        }
        return response.sendFile("index.html", { root: staticDir }, (error) => {
            if (error) {
                next(notFound("Not found"));
            }
        });
    });
}

export function createApp({ db, staticDir, modules = defaultModules, log = console.error }) {
    for (const feature of modules) {
        if (feature.tables) {
            db.exec(feature.tables);
        }
    }

    const app = express();
    app.disable("x-powered-by");
    app.use(express.json());

    const api = express.Router();
    for (const feature of modules) {
        feature.routes(api, db);
    }
    app.use("/api", api);
    app.use("/api", sendNotFound);

    if (staticDir) {
        serveWeb(app, staticDir);
    }
    app.use(sendNotFound);
    app.use(errorHandler(log));
    return app;
}
