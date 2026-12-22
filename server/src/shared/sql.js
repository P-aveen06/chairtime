// Column names come from the code that calls this (the readers passed to readChanges), never from the request.
export function updateRow(db, table, id, changes) {
    const fields = Object.keys(changes);
    if (fields.length === 0) {
        return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
    }
    const assignments = fields.map((field) => `${field} = ?`).join(", ");
    return db.prepare(`UPDATE ${table} SET ${assignments} WHERE id = ? RETURNING *`).get(...Object.values(changes), id);
}
