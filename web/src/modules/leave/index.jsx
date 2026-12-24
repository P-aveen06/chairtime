import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function statusLabel(status) {
    if (status === "asked") return "Pending";
    if (status === "approved") return "Approved";
    return "Declined";
}

function LeavePage() {
    const loadRequests = useCallback(() => request("GET", "/leave"), []);
    const { data: requests = [], error: loadError, reload } = useLoad(loadRequests, []);
    const [actionError, setActionError] = useState(null);

    async function askForLeave(values) {
        setActionError(null);
        await request("POST", "/leave", {
            person: values.person,
            firstDay: values.firstDay,
            lastDay: values.lastDay,
            reason: values.reason,
        });
        await reload();
    }

    async function answer(item, status) {
        setActionError(null);
        await request("POST", `/leave/${item.id}/answer`, { status });
        await reload();
    }

    const columns = [
        { header: "Person", render: (item) => item.person },
        { header: "Dates", render: (item) => `${item.firstDay} to ${item.lastDay}` },
        { header: "Days", render: (item) => `${item.days} days` },
        { header: "Reason", render: (item) => item.reason },
        { header: "Status", render: (item) => statusLabel(item.status) },
        { header: "Actions", render: (item) => item.status === "asked" ? <>
            <ActionButton onClick={() => answer(item, "approved")} onError={setActionError}>Approve {item.person}</ActionButton>{" "}
            <ActionButton variant="danger" onClick={() => answer(item, "declined")} onError={setActionError}>Decline {item.person}</ActionButton>
        </> : "" },
    ];

    return <section>
        <h1>Leave</h1>
        <Form initialValues={{ person: "", firstDay: "", lastDay: "", reason: "" }} submitLabel="Ask for leave" onSubmit={askForLeave} resetOnSuccess={false}>
            <Field label="Person" name="person" required />
            <Field label="First day" name="firstDay" type="date" required />
            <Field label="Last day" name="lastDay" type="date" required />
            <Field label="Reason" name="reason" required />
        </Form>
        {loadError ? <p role="alert">{loadError.message}</p> : null}
        {actionError ? <p role="alert">{actionError.message}</p> : null}
        <DataTable columns={columns} rows={requests} emptyText="No leave requests yet" />
    </section>;
}

export default { menu: { label: "Leave", to: "/leave", order: 90 }, routes: [{ path: "/leave", element: <LeavePage /> }] };
