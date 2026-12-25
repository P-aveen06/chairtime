import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function StaffPage() {
    const loadStaff = useCallback(() => request("GET", "/staff"), []);
    const { data: staff = [], error: loadError, reload } = useLoad(loadStaff, []);

    async function addStaffMember(values) {
        const created = await request("POST", "/staff", { name: values.name, title: values.title });
        reload();
        return created;
    }

    const columns = [
        { header: "Staff name", render: (member) => <Link to={`/staff/${member.id}`}>{member.name}</Link> },
        { header: "Job title", render: (member) => member.title },
    ];

    return (
        <section>
            <h1>Staff</h1>
            <Form initialValues={{ name: "", title: "" }} submitLabel="Add staff member" onSubmit={addStaffMember}>
                <Field label="Staff name" name="name" required />
                <Field label="Job title" name="title" required />
            </Form>
            {loadError ? <p role="alert">{loadError.message}</p> : null}
            <DataTable columns={columns} rows={staff} emptyText="No staff yet" emptyHint="Add the first person with the form above." />
        </section>
    );
}

function StaffDetailPage() {
    const { id } = useParams();
    const loadStaffMember = useCallback(() => request("GET", `/staff/${id}`), [id]);
    const { data: member, error: loadError, reload } = useLoad(loadStaffMember, [id]);
    const [actionError, setActionError] = useState(null);
    const [saved, setSaved] = useState(false);

    async function save(values) {
        setSaved(false);
        const updated = await request("PATCH", `/staff/${id}`, { name: values.name, title: values.title });
        setSaved(true);
        reload();
        return updated;
    }

    async function setActive(active) {
        setActionError(null);
        await request("PATCH", `/staff/${id}`, { active });
        reload();
    }

    if (loadError) return <p role="alert">{loadError.message}</p>;
    if (!member) return <p>Loading staff member…</p>;

    return (
        <section>
            <h1>{member.name}</h1>
            {member.active ? null : <p>No longer works here</p>}
            <Form key={member.id} initialValues={{ name: member.name, title: member.title }} submitLabel="Save changes" onSubmit={save}>
                <Field label="Staff name" name="name" required />
                <Field label="Job title" name="title" required />
            </Form>
            {saved ? <p>Saved</p> : null}
            {actionError ? <p role="alert">{actionError.message}</p> : null}
            <ActionButton variant={member.active ? "danger" : "primary"} onClick={() => setActive(!member.active)} onError={setActionError}>
                {member.active ? "Mark as inactive" : "Mark as active"}
            </ActionButton>
        </section>
    );
}

export default {
    menu: { label: "Staff", to: "/staff", order: 20 },
    routes: [
        { path: "/staff", element: <StaffPage /> },
        { path: "/staff/:id", element: <StaffDetailPage /> },
    ],
};
