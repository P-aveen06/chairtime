export default function DataTable({ columns, rows, emptyText, emptyHint }) {
    if (rows.length === 0) {
        return (
            <div className="empty">
                <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 6v18h20V6zM10 20v8h28v-8M24 28v10M14 42c2-3 6-4 10-4s8 1 10 4" /></svg>
                <p><strong>{emptyText}</strong></p>
                {emptyHint ? <p>{emptyHint}</p> : null}
            </div>
        );
    }
    return (
        <>
        <div className="table-wrap">
            <table>
                <thead>
                    <tr>
                        {columns.map((column) => (
                            <th key={column.header} scope="col">
                                {column.header}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr key={row.id ?? index}>
                            {columns.map((column) => (
                                <td key={column.header}>{column.render(row)}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
        {rows.length >= 2 && <p className="table-count">{rows.length} in this list</p>}
        </>
    );
}
