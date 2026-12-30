import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { request } from "../../api.js";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { visitAddress } from "./visit-address.js";

export default function ChooseClient({ clients, choices, reload }) {
    const [query, setQuery] = useState("");
    const navigate = useNavigate();
    const normalized = query.trim().toLocaleLowerCase();
    const matches = clients.filter((client) => String(client.name).toLocaleLowerCase().includes(normalized) || String(client.phone).toLocaleLowerCase().includes(normalized));
    const shown = matches.slice(0, 8);

    async function addClient(values) {
        const created = await request("POST", "/clients", { name: values.name, phone: values.phone, email: values.email });
        const refreshedClients = await reload();
        const refreshedClient = refreshedClients.find((client) => String(client.id) === String(created.id)) ?? created;
        navigate(visitAddress(choices, { client: String(refreshedClient.id) }), { state: { selectedClient: refreshedClient } });
    }

    return <>
        <h2>For whom?</h2>
        <div className="client-search"><Field label="Find a client" name="query" value={query} onChange={setQuery} /></div>
        {shown.length ? <ul className="choice-cards">{shown.map((client) => <li key={client.id}>
            <Link className="choice-card" to={visitAddress(choices, { client: String(client.id) })}><strong>{client.name}</strong><span>{client.phone}</span></Link>
        </li>)}</ul> : <p>Nobody found. Add a new client below.</p>}
        {matches.length > 8 ? <p>And {matches.length - 8} more. Type a name or a phone number.</p> : null}
        <h3>New here?</h3>
        <div className="book-client-form"><Form initialValues={{ name: "", phone: "", email: "" }} submitLabel="Add and choose" onSubmit={addClient}>
            <Field label="New name" name="name" required />
            <Field label="Phone" name="phone" required />
            <Field label="Email" name="email" />
        </Form></div>
    </>;
}
