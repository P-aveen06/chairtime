import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function WaitingListPage() {
    const loadEntries = useCallback(() => request("GET", "/waiting-list"), []);
    const loadOffered = useCallback(() => request("GET", "/waiting-list?status=offered"), []);
    const { data: entries = [], error, reload } = useLoad(loadEntries, []);
    const { data: offered = [], error: offeredError, reload: reloadOffered } = useLoad(loadOffered, []);
    const [refreshError, setRefreshError] = useState(null);
    const orderedEntries = [...entries].sort((left, right) => left.askedOn.localeCompare(right.askedOn) || left.id - right.id);
    const orderedOffered = [...offered].sort((left, right) => left.askedOn.localeCompare(right.askedOn) || left.id - right.id);
    const refreshLists = () => { reload(); reloadOffered(); };

    async function changeStatus(entry, status) {
        await request("POST", `/waiting-list/${entry.id}/status`, { status });
        refreshLists();
    }

    async function addEntry(values) {
        await request("POST", "/waiting-list", {
            name: values.name,
            phone: values.phone,
            wants: values.wants,
            askedOn: values.askedOn,
        });
        refreshLists();
    }

    const columns = [
        { header: "Name", render: (entry) => <>{entry.name}<span> </span></> },
        { header: "Phone", render: (entry) => <>{entry.phone}<span> </span></> },
        { header: "Wants", render: (entry) => <>{entry.wants}<span> </span></> },
        { header: "Asked on", render: (entry) => <>{entry.askedOn}<span> </span></> },
        { header: "Action", render: (entry) => <ActionButton onClick={() => changeStatus(entry, "offered")} onError={setRefreshError}>Offer a place to {entry.name}</ActionButton> },
    ];
    const offeredColumns = [
        ...columns.slice(0, 4),
        { header: "Response", render: (entry) => <><ActionButton onClick={() => changeStatus(entry, "booked")} onError={setRefreshError}>{entry.name} said yes</ActionButton><span> </span><ActionButton onClick={() => changeStatus(entry, "waiting")} onError={setRefreshError}>{entry.name} said no</ActionButton></> },
    ];

    return (
        <section>
            <h1>Waiting list</h1>
            <Form initialValues={{ name: "", phone: "", wants: "", askedOn: "" }} submitLabel="Add to list" onSubmit={addEntry}>
                <Field label="Name" name="name" required />
                <Field label="Phone" name="phone" required />
                <Field label="Wants" name="wants" required />
                <Field label="Asked on" name="askedOn" type="date" required />
            </Form>
            {error ? <p role="alert">{error.message}</p> : null}
            {refreshError ? <p role="alert">{refreshError.message}</p> : null}
            {offeredError ? <p role="alert">{offeredError.message}</p> : null}
            <ActionButton onClick={refreshLists} onError={setRefreshError}>Refresh list</ActionButton>
            <DataTable columns={columns} rows={orderedEntries} emptyText="Nobody is waiting" />
            <h2>Offered</h2>
            <DataTable columns={offeredColumns} rows={orderedOffered} emptyText="No open offers" />
        </section>
    );
}

export default {
    menu: { label: "Waiting list", to: "/waiting-list", order: 60 },
    routes: [{ path: "/waiting-list", element: <WaitingListPage /> }],
};
