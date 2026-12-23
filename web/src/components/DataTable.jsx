export default function DataTable({ columns, rows, emptyText }) {
    if (rows.length === 0) {
        return <p className="empty">{emptyText}</p>;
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
