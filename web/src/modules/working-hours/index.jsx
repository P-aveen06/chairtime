import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function StaffHoursList() {
    const loadStaff = useCallback(() => request("GET", "/staff"), []);
    const { data: staff = [], error } = useLoad(loadStaff, []);
    const columns = [{ header: "Staff name", render: (member) => <Link to={`/working-hours/${member.id}`}>{member.name}</Link> }];
    return <section><h1>Working hours</h1>{error ? <p role="alert">{error.message}</p> : <DataTable columns={columns} rows={staff} emptyText="Add staff first" />}</section>;
}

function StaffHoursDetail() {
    const { id } = useParams();
    const load = useCallback(async () => {
        const [member, hours] = await Promise.all([request("GET", `/staff/${id}`), request("GET", `/staff/${id}/hours`)]);
        return { member, hours };
    }, [id]);
    const { data, error, reload } = useLoad(load, [id]);
    const [saved, setSaved] = useState(false);
    if (error) return <p role="alert">{error.message}</p>;
    if (!data) return <p>Loading working hours…</p>;
    const initialValues = Object.fromEntries(weekdays.flatMap((day, index) => {
        const hours = data.hours.find((entry) => entry.weekday === index + 1);
        return [[`${day} start`, hours?.start ?? ""], [`${day} end`, hours?.end ?? ""]];
    }));
    async function save(values) {
        setSaved(false);
        const hours = [];
        weekdays.forEach((day, index) => {
            const start = values[`${day} start`];
            const end = values[`${day} end`];
            if (!start && !end) return;
            if (!start || !end) throw new Error("Enter both times");
            if (end <= start) throw new Error("end must be after start");
            hours.push({ weekday: index + 1, start, end });
        });
        await request("PUT", `/staff/${id}/hours`, { hours });
        setSaved(true);
        reload();
    }
    return <section><h1>{data.member.name}</h1><Form key={`${id}-${JSON.stringify(data.hours)}`} initialValues={initialValues} submitLabel="Save hours" onSubmit={save} resetOnSuccess={false}>
        {weekdays.map((day) => <div key={day}><Field label={`${day} start`} name={`${day} start`} type="time" /><Field label={`${day} end`} name={`${day} end`} type="time" /></div>)}
    </Form>{saved ? <p>Saved</p> : null}</section>;
}

export default {
    menu: { label: "Working hours", to: "/working-hours", order: 40 },
    routes: [
        { path: "/working-hours", element: <StaffHoursList /> },
        { path: "/working-hours/:id", element: <StaffHoursDetail /> },
    ],
};
