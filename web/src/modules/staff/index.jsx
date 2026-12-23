import { useCallback } from "react";
import { request } from "../../api.js";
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
        { header: "Staff name", render: (member) => member.name },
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
            <DataTable columns={columns} rows={staff} emptyText="No staff yet" />
        </section>
    );
}

export default {
    menu: { label: "Staff", to: "/staff", order: 20 },
    routes: [{ path: "/staff", element: <StaffPage /> }],
};
