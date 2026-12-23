import { useCallback, useState } from "react";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function OpenSlotsPage() {
    const loadNames = useCallback(async () => {
        const [staff, services] = await Promise.all([request("GET", "/staff"), request("GET", "/services")]);
        return { staff, services };
    }, []);
    const { data, error: loadError } = useLoad(loadNames, []);
    const [slots, setSlots] = useState(null);

    async function findTimes(values) {
        const staff = data.staff.find((member) => member.name === values.staff);
        if (!staff) throw new Error("No staff member with that name");
        const service = data.services.find((item) => item.name === values.service);
        if (!service) throw new Error("No service with that name");
        const found = await request("GET", `/staff/${staff.id}/open-slots?date=${encodeURIComponent(values.date)}&serviceId=${service.id}`);
        setSlots([...found].sort((left, right) => left.localeCompare(right)));
    }

    const columns = [{ header: "Available time", render: (time) => time }];
    if (loadError) return <p role="alert">{loadError.message}</p>;
    if (!data) return <p>Loading open slots…</p>;

    return (
        <section>
            <h1>Open slots</h1>
            <Form initialValues={{ staff: "", service: "", date: "" }} submitLabel="Find times" onSubmit={findTimes} resetOnSuccess={false}>
                <Field label="Staff member" name="staff" suggestions={data.staff.map((member) => member.name)} required />
                <Field label="Service" name="service" suggestions={data.services.map((service) => service.name)} required />
                <Field label="Date" name="date" type="date" required />
            </Form>
            {slots === null ? null : <DataTable columns={columns} rows={slots} emptyText="No free times on this day." />}
        </section>
    );
}

export default {
    menu: { label: "Free times", to: "/open-slots", order: 6 },
    routes: [{ path: "/open-slots", element: <OpenSlotsPage /> }],
};
