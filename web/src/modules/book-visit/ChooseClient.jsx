import { useState } from "react";
import { Link, useNavigate } from "react-router";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { request } from "../../api.js";
import { visitAddress } from "./visit-address.js";

export default function ChooseClient({ clients, choices, reload }) {
    const [query, setQuery] = useState("");
    const navigate = useNavigate();
    const matching = clients.filter((client) => `${client.name} ${client.phone}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    const shown = matching.slice(0, 8);

    async function addClient(values) {
        const created = await request("POST", "/clients", { name: values.name, phone: values.phone, email: values.email });
        const clients = await request("GET", "/clients");
        reload();
        const selected = clients.find((client) => String(client.id) === String(created.id));
        if (selected) navigate(visitAddress(choices, { client: String(selected.id) })).catch(() => {});
    }

    return <>
        <h2>For whom?</h2>
        <Field label="Find a client" name="query" value={query} onChange={setQuery} />
        {shown.length ? <ul className="choice-cards">{shown.map((client) => <li key={client.id}>
            <Link className="choice-card" to={visitAddress(choices, { client: String(client.id) })}><strong>{client.name}</strong><span>{client.phone}</span></Link>
        </li>)}</ul> : <p>Nobody found. Add a new client below.</p>}
        {matching.length > 8 ? <p>And {matching.length - 8} more. Type a name or a phone number.</p> : null}
        <h3>New here?</h3>
        <Form initialValues={{ name: "", phone: "", email: "" }} submitLabel="Add and choose" onSubmit={addClient}>
            <Field label="New name" name="name" required />
            <Field label="Phone" name="phone" required />
            <Field label="Email" name="email" />
        </Form>
    </>;
}
