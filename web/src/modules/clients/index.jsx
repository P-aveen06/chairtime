import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function ClientsPage() {
    const [query, setQuery] = useState("");
    const loadClients = useCallback(() => {
        const path = query ? `/clients?q=${encodeURIComponent(query)}` : "/clients";
        return request("GET", path);
    }, [query]);
    const { data: clients = [], error: loadError, reload } = useLoad(loadClients, [query]);
    const [searchError, setSearchError] = useState(null);

    async function addClient(values) {
        const created = await request("POST", "/clients", {
            name: values.name,
            phone: values.phone,
            email: values.email,
        });
        reload();
        return created;
    }

    function changeQuery(value) {
        setQuery(value);
        setSearchError(null);
    }

    const columns = [
        { header: "Client", render: (client) => client.name },
        { header: "Phone", render: (client) => client.phone },
        { header: "Email", render: (client) => client.email || "" },
    ];

    return (
        <section>
            <h1>Clients</h1>
            <Form initialValues={{ name: "", phone: "", email: "" }} submitLabel="Add client" onSubmit={addClient}>
                <Field label="Client name" name="name" required />
                <Field label="Phone" name="phone" required />
                <Field label="Email" name="email" />
            </Form>
            <Field label="Find a client" name="query" value={query} onChange={changeQuery} />
            {query ? <ActionButton onClick={() => changeQuery("")} onError={setSearchError}>Clear search</ActionButton> : null}
            {loadError ? <p role="alert">{loadError.message}</p> : null}
            {searchError ? <p role="alert">{searchError.message}</p> : null}
            <DataTable columns={columns} rows={clients} emptyText={query ? "No clients match" : "No clients yet"} />
        </section>
    );
}

export default {
    menu: { label: "Clients", to: "/clients", order: 30 },
    routes: [{ path: "/clients", element: <ClientsPage /> }],
};
