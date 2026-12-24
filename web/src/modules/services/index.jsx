import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import ActionButton from "../../components/ActionButton.jsx";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { centsToText, textToCents } from "../../format.js";
import { useLoad } from "../../hooks/use-load.js";

function ServicesPage() {
    const loadServices = useCallback(() => request("GET", "/services"), []);
    const { data: services = [], error: loadError, reload } = useLoad(loadServices, []);

    async function addService(values) {
        const created = await request("POST", "/services", {
            name: values.name,
            minutes: Number(values.minutes),
            priceCents: textToCents(values.price),
        });
        reload();
        return created;
    }

    const columns = [
        { header: "Service", render: (service) => <Link to={`/services/${service.id}`}>{service.name}</Link> },
        { header: "Minutes", render: (service) => `${service.minutes} min` },
        { header: "Price", render: (service) => centsToText(service.priceCents) },
    ];

    return (
        <section>
            <h1>Services</h1>
            <Form initialValues={{ name: "", minutes: "", price: "" }} submitLabel="Add service" onSubmit={addService}>
                <Field label="Service name" name="name" required />
                <Field label="Minutes" name="minutes" type="number" required />
                <Field label="Price" name="price" inputMode="decimal" required />
            </Form>
            {loadError ? <p role="alert">{loadError.message}</p> : null}
            <DataTable columns={columns} rows={services} emptyText="No services yet" emptyHint="Add your first service with the form above." />
        </section>
    );
}

function ServiceDetailPage() {
    const { id } = useParams();
    const loadService = useCallback(() => request("GET", `/services/${id}`), [id]);
    const { data: service, error: loadError, reload } = useLoad(loadService, [id]);
    const [actionError, setActionError] = useState(null);
    const [saved, setSaved] = useState(false);

    async function save(values) {
        setSaved(false);
        const updated = await request("PATCH", `/services/${id}`, {
            name: values.name,
            minutes: Number(values.minutes),
            priceCents: textToCents(values.price),
        });
        setSaved(true);
        reload();
        return updated;
    }

    async function setArchived(archived) {
        setActionError(null);
        await request("PATCH", `/services/${id}`, { archived });
        reload();
    }

    if (loadError) return <p role="alert">{loadError.message}</p>;
    if (!service) return <p>Loading service…</p>;

    return (
        <section>
            <h1>{service.name}</h1>
            {service.archived ? <p>This service is archived</p> : null}
            <Form key={service.id} initialValues={{ name: service.name, minutes: String(service.minutes), price: centsToText(service.priceCents) }} submitLabel="Save changes" onSubmit={save}>
                <Field label="Service name" name="name" required />
                <Field label="Minutes" name="minutes" type="number" required />
                <Field label="Price" name="price" inputMode="decimal" required />
            </Form>
            {saved ? <p>Saved</p> : null}
            {actionError ? <p role="alert">{actionError.message}</p> : null}
            <ActionButton variant={service.archived ? "primary" : "danger"} onClick={() => setArchived(!service.archived)} onError={setActionError}>
                {service.archived ? "Restore service" : "Archive service"}
            </ActionButton>
        </section>
    );
}

export default {
    menu: { label: "Services", to: "/services", order: 10 },
    routes: [
        { path: "/services", element: <ServicesPage /> },
        { path: "/services/:id", element: <ServiceDetailPage /> },
    ],
};
