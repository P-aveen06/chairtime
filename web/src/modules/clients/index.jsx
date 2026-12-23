import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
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
        { header: "Client", render: (client) => <Link to={`/clients/${client.id}`}>{client.name}</Link> },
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

function ClientDetailPage() {
    const { id } = useParams();
    const loadClient = useCallback(() => request("GET", `/clients/${id}`), [id]);
    const loadNotes = useCallback(() => request("GET", `/clients/${id}/notes`), [id]);
    const { data: client, error: clientError } = useLoad(loadClient, [id]);
    const { data: notes = [], error: notesError, reload } = useLoad(loadNotes, [id]);
    const [actionError, setActionError] = useState(null);

    async function addNote(values) {
        setActionError(null);
        await request("POST", `/clients/${id}/notes`, { date: values.date, text: values.text });
        reload();
    }

    async function deleteNote(note) {
        setActionError(null);
        await request("DELETE", `/clients/${id}/notes/${note.id}`);
        reload();
    }

    if (clientError) return <p role="alert">{clientError.message}</p>;
    if (!client) return <p>Loading client…</p>;

    const orderedNotes = [...notes].sort((left, right) => right.date.localeCompare(left.date));
    const columns = [
        { header: "Date", render: (note) => note.date },
        { header: "Note", render: (note) => note.text },
        { header: "Actions", render: (note) => <ActionButton variant="danger" onClick={() => deleteNote(note)} onError={setActionError}>Delete note {note.date}</ActionButton> },
    ];

    return (
        <section>
            <h1>{client.name}</h1>
            <p>{client.phone}</p>
            {client.email ? <p>{client.email}</p> : null}
            <Form initialValues={{ date: "", text: "" }} submitLabel="Add note" onSubmit={addNote}>
                <Field label="Note date" name="date" type="date" required />
                <Field label="Note text" name="text" required />
            </Form>
            {notesError ? <p role="alert">{notesError.message}</p> : null}
            {actionError ? <p role="alert">{actionError.message}</p> : null}
            <DataTable columns={columns} rows={orderedNotes} emptyText="No notes yet" />
        </section>
    );
}

export default {
    menu: { label: "Clients", to: "/clients", order: 30 },
    routes: [
        { path: "/clients", element: <ClientsPage /> },
        { path: "/clients/:id", element: <ClientDetailPage /> },
    ],
};
