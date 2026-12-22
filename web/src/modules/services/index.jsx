import { useCallback } from "react";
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
        { header: "Service", render: (service) => service.name },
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
            <DataTable columns={columns} rows={services} emptyText="No services yet" />
        </section>
    );
}

export default {
    menu: { label: "Services", to: "/services", order: 10 },
    routes: [{ path: "/services", element: <ServicesPage /> }],
};
