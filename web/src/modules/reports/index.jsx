import { useState } from "react";
import { request } from "../../api.js";
import BarChart from "../../components/BarChart.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { centsToText } from "../../format.js";

function ReportsPage() {
    const [reports, setReports] = useState(null);

    async function showReport(values) {
        if (!values.from) throw new Error("from is required");
        if (!values.to) throw new Error("to is required");
        const query = `from=${encodeURIComponent(values.from)}&to=${encodeURIComponent(values.to)}`;
        const [staff, services] = await Promise.all([
            request("GET", `/reports/staff?${query}`),
            request("GET", `/reports/services?${query}`),
        ]);
        setReports({ staff, services });
    }

    let content = null;
    if (reports) {
        if (reports.staff.length === 0 && reports.services.length === 0) {
            content = <p>No bookings in these dates</p>;
        } else {
            content = <>
                <h2>Time by person</h2>
                <DataTable columns={[{ header: "Person", render: (person) => person.name }, { header: "Minutes", render: (person) => `${person.bookedMinutes} minutes` }]} rows={reports.staff} emptyText="No staff report" />
                <BarChart label="Time by person" items={reports.staff.map((person) => ({ label: person.name, value: person.bookedMinutes }))} />
                <h2>Income by service</h2>
                <DataTable columns={[{ header: "Service", render: (service) => service.name }, { header: "Income", render: (service) => centsToText(service.priceCents) }]} rows={reports.services} emptyText="No service report" />
            </>;
        }
    }

    return <section>
        <h1>Reports</h1>
        <Form initialValues={{ from: "", to: "" }} submitLabel="Show report" onSubmit={showReport} resetOnSuccess={false}>
            <Field label="From" name="from" type="date" />
            <Field label="To" name="to" type="date" />
        </Form>
        {content}
    </section>;
}

export default { menu: { label: "Reports", to: "/reports", order: 130 }, routes: [{ path: "/reports", element: <ReportsPage /> }] };
