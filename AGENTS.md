# Agent guide

Features are added one small card at a time. Add a module folder with its tests. A card may also change an earlier feature's own module and its tests when the card needs it (for example, adding a count to an existing list). It must not change `server/src/app.js`, `web/src/App.jsx` or the module loader `server/src/load-modules.js`.

## Where a feature goes
- Server module: `server/src/modules/<name>/index.js`
- Server test: `server/test/<name>.test.js`, starting with `startApp` from `./support.js`
- Web module: `web/src/modules/<name>/index.jsx`
- Web test: `web/test/<name>.test.jsx`. `web/test/setup.js` runs before every web test: it adds the jest-dom matchers and unmounts after each test. Import `renderApp` or `deferred` from `./support.jsx` when a test needs them. A test that needs the API mocks `../src/api.js`: `vi.mock("../src/api.js", () => ({ request: vi.fn() }))`.

## Server module contract
Every folder in `server/src/modules/` is loaded in name order. All `tables` run before any `routes`.

```js
export const tables = "CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)";

export function routes(api, db) {
    api.get("/notes", (_request, response) => {
        response.json(db.prepare("SELECT id, text FROM notes ORDER BY id").all());
    });
}
```
`api` is one Express router mounted at `/api`. `tables` is optional; `routes` is required.

## Web module contract
Every folder in `web/src/modules/` is loaded automatically. `menu` is optional; without `order`, a menu entry sorts as 0.

```jsx
export default {
    menu: { label: "Notes", to: "/notes", order: 10 },
    routes: [{ path: "/notes", element: <NotesPage /> }],
};
```

## Page conventions
- A list page is at `/things` (for example `/products`). One item's page is at `/things/:id` (for example `/products/3`).
- In a list, each item's name is a link to that item's page.

## Shared server helpers (`server/src/shared/`)
- `errors.js`: `badRequest(message)`, `notFound(message)`, `conflict(message)`; throw them.
- `validation.js`: `readText`, `readWholeNumber`, `readEmail`, `readChoice`, `readDate`, `readTime` take `(body, field, options)` and return a clean value or throw a 400 naming the field.
- `validation.js`: `readId(params, name)` returns a positive whole number or throws 404.
- `validation.js`: `readChanges(body, readers)` reads only the fields present in the body, for PATCH. A reader is `(body, field)`, so `{ title: readText }` works.
- `db.js`: `openDatabase(file)` opens SQLite with foreign keys on.
- `sql.js`: `updateRow(db, table, id, changes)` updates the named columns and returns the row, or undefined when no row has the id. Column names come from code.
- Rows from `node:sqlite` have no prototype: spread them (`{ ...row }`) before `deepEqual` in tests.

## Shared web helpers (`web/src/`)
- `api.js`: `request(method, "/products", body)` adds `/api`, returns the JSON, and throws an Error with the API's message.
- `format.js`: `centsToText(1250)` gives "12.50"; `textToCents("12.5")` gives 1250, or NaN if invalid.
- `hooks/use-load.js`: `useLoad(loader, deps)` returns `{ data, error, loading, reload }`. The loader returns a promise. `reload()` keeps showing the old data until the new data arrives, and a failed reload sets `error` and keeps the data.
- `components/Field.jsx`: label, name, type, value, onChange(value), required, suggestions, inputMode.
- `components/ChoiceField.jsx`: label, name, choices as `{ value, label }`, value, onChange(value).
- `components/CheckboxField.jsx`: label, name, value, onChange(checked).
- `components/Form.jsx`: initialValues, submitLabel, onSubmit(values), onCancel. Children are fields or a function that gets the values. Fields inside a Form take their value by `name`. Give a Form a new `key` to start it from other values.
- `components/Notice.jsx`: children; shows them as a `role="alert"` message, or nothing.
- `components/DataTable.jsx`: columns as `{ header, render(row) }`, rows, emptyText.
- `components/ActionButton.jsx`: children, variant (primary, secondary, danger), onClick (async), onError(error).
- `components/BarChart.jsx`: label, items as `{ label, value }`.

## Rules
- No new packages. Use what is installed.
- No browser dialogs (`alert`, `confirm`, `prompt`).
- No dropdowns: use `Field` with `suggestions`, or `ChoiceField` radio buttons.
- Row buttons are named with the action and the item: "Edit Blue mug".
- No label may be part of another label on the same page.
- A required mark or hint must not change a label's name.
- Forms never block on the browser's required check; the API's message is shown.
- Money is whole cents (`priceCents`). Convert text with `textToCents`.
- Ids come from SQLite, never random.
- Dates come from the request, not the clock.
- Always pass a compare function to `sort()`.
- No regular expressions for emails.
- SQL only with `?` placeholders; never build SQL from input.
- Every change has tests and keeps 80% line coverage on each side.
- Before finishing, run `npm run lint` and `npm test`.
