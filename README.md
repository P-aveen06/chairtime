# Chairtime

Appointments for a salon or clinic. Features are added one small card at a time to an Express API with SQLite (`node:sqlite`) and a React web app with tests on both sides. It includes one example server module (`health`) and the shared helpers that feature modules use. Feature work goes in new module folders; see [AGENTS.md](AGENTS.md).

## Run

Use Node 22 (see `.nvmrc`; `engines` is `>=22.22.2 <23`).

```sh
npm ci
npm run dev    # API on PORT (default 3000) and the Vite dev server, which proxies /api to it
npm start      # builds the web app, then serves the API and the web app on PORT
npm run build --workspace web  # builds the web app into web/dist only
```

With `npm start`, open http://localhost:3000. With `npm run dev`, open the Vite address it prints.

## Test and lint

```sh
npm test               # server tests (node:test) and web tests (Vitest)
npm run test:coverage  # the same tests with line coverage, written to server/coverage and web/coverage
npm run lint           # ESLint, including the SonarJS rules
```

## Layout

- `server/src/app.js`: builds the Express app. `server/src/load-modules.js` loads every folder in `server/src/modules/`.
- `server/src/modules/health/`: the example module, `GET /api/health`.
- `server/src/shared/`: error helpers, input validation and the `updateRow` helper.
- `server/src/db.js`, `server/src/start.js`, `server/src/index.js`: database, start and shutdown, entry point.
- `server/test/`: server tests. `support.js` provides `startApp`.
- `web/src/App.jsx`: header, menu and routes. Every folder in `web/src/modules/` adds a page.
- `web/src/components/`, `web/src/hooks/`, `web/src/api.js`, `web/src/format.js`: shared UI pieces.
- `web/test/`: web tests. `support.jsx` provides `renderApp`.

## Environment variables

Listed in `.env.example`. The server reads them from the environment; it does not read `.env` files.

- `PORT`: the port to listen on. Default 3000.
- `DATABASE_FILE`: the SQLite file to open. When unset or empty, the database is in memory and every start begins empty.

For example: `PORT=4000 DATABASE_FILE=/tmp/data.db npm start`.

Node prints an `ExperimentalWarning` for `node:sqlite` when the server starts. This is expected on Node 22.

## CI and SonarQube Cloud

`.github/workflows/sonar.yml` runs on pushes to `main` and `agent/**` and on pull requests. It installs with `npm ci --ignore-scripts`, runs `npm run test:coverage`, and then scans with SonarQube Cloud at `https://sonarqube.us`. The scan needs a `SONAR_TOKEN` repository secret. `sonar-project.properties` sets the project key, the organization, and the two coverage reports, `server/coverage/lcov.info` and `web/coverage/lcov.info`.
