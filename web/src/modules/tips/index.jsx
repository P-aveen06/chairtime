import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { useFormBinding } from "../../components/form-context.js";
import { centsToText, textToCents } from "../../format.js";

function AddPersonButton({ values, addPerson, onError }) {
    const person = useFormBinding("person");
    const hours = useFormBinding("hours");
    return <ActionButton onClick={() => addPerson(values, (name, value) => (name === "person" ? person : hours).onChange(value))} onError={onError}>Add person</ActionButton>;
}

function TipsPage() {
    const loadShares = useCallback(() => request("GET", "/tip-shares"), []);
    const { data: shares = [], error: loadError, reload } = useLoad(loadShares, []);
    const [people, setPeople] = useState([]);
    const [actionError, setActionError] = useState(null);
    const [latest, setLatest] = useState(null);

    function addPerson(values, setValue) {
        setActionError(null);
        const name = values.person.trim();
        const hours = Number(values.hours);
        if (!name) throw new Error("Person is required");
        if (!Number.isInteger(hours) || hours < 1 || hours > 24) throw new Error("Hours must be a whole number from 1 to 24");
        setPeople((current) => [...current, { name, hours }]);
        setValue("person", "");
        setValue("hours", "");
    }

    async function share(values) {
        setActionError(null);
        const totalCents = textToCents(values.tipJar);
        if (!Number.isInteger(totalCents) || totalCents < 1) throw new Error("Tip jar must be at least 0.01");
        const result = await request("POST", "/tip-shares", {
            date: values.date,
            totalCents,
            people,
        });
        setLatest(result);
        setPeople([]);
        reload();
    }

    const columns = [
        { header: "Tip date", render: (share) => share.date },
        { header: "Allocations", render: (share) => share.people.map((person) => `${person.name} gets ${centsToText(person.shareCents)}`).join("; ") },
    ];

    return <section>
        <h1>Tip sharing</h1>
        <Form initialValues={{ date: "", tipJar: "", person: "", hours: "" }} submitLabel="Share tips" onSubmit={share} resetOnSuccess={false}>
            {(values) => <>
                <Field label="Tip date" name="date" type="date" />
                <Field label="Tip jar" name="tipJar" inputMode="decimal" />
                <Field label="Person" name="person" />
                <Field label="Hours" name="hours" inputMode="numeric" />
                <AddPersonButton values={values} addPerson={addPerson} onError={setActionError} />
            </>}
        </Form>
        {people.length > 0 ? <ul>{people.map((person, index) => <li key={`${person.name}-${index}`}>{person.name}, {person.hours} hours</li>)}</ul> : null}
        {latest ? <p>{latest.people.map((person) => `${person.name} gets ${centsToText(person.shareCents)}`).join("; ")}</p> : null}
        {loadError ? <p role="alert">{loadError.message}</p> : null}
        {actionError ? <p role="alert">{actionError.message}</p> : null}
        <DataTable columns={columns} rows={shares} emptyText="No tips shared yet" />
    </section>;
}

export default { menu: { label: "Tip sharing", to: "/tips", order: 120 }, routes: [{ path: "/tips", element: <TipsPage /> }] };
