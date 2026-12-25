import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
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
        const [member, hours, daysOff] = await Promise.all([request("GET", `/staff/${id}`), request("GET", `/staff/${id}/hours`), request("GET", `/staff/${id}/days-off`)]);
        return { member, hours, daysOff };
    }, [id]);
    const { data, error, reload } = useLoad(load, [id]);
    const [saved, setSaved] = useState(false);
    const [dayOffError, setDayOffError] = useState(null);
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
    async function addDayOff(values) {
        setDayOffError(null);
        await request("POST", `/staff/${id}/days-off`, { date: values.date });
        reload();
    }
    async function removeDayOff(dayOff) {
        setDayOffError(null);
        try {
            await request("DELETE", `/staff/${id}/days-off/${dayOff.id}`);
            reload();
        } catch (failure) {
            setDayOffError(failure.message);
        }
    }
    const dayOffColumns = [{ header: "Date", render: (dayOff) => dayOff.date }, { header: "Actions", render: (dayOff) => <ActionButton variant="danger" onClick={() => removeDayOff(dayOff)} onError={(failure) => setDayOffError(failure.message)}>Remove day off {dayOff.date}</ActionButton> }];
    return <section><h1>{data.member.name}</h1><Form key={`hours-${id}-${JSON.stringify(data.hours)}`} initialValues={initialValues} submitLabel="Save hours" onSubmit={save} resetOnSuccess={false}>
        {weekdays.map((day) => <div key={day}><Field label={`${day} start`} name={`${day} start`} type="time" /><Field label={`${day} end`} name={`${day} end`} type="time" /></div>)}
    </Form>{saved ? <p>Saved</p> : null}<Form key={`days-off-${id}-${JSON.stringify(data.daysOff)}`} initialValues={{ date: "" }} submitLabel="Add day off" onSubmit={addDayOff}>
        <Field label="Date off" name="date" type="date" />
    </Form><div role="status">{data.daysOff.length ? <DataTable columns={dayOffColumns} rows={[...data.daysOff].sort((left, right) => left.date.localeCompare(right.date))} /> : "No days off planned"}</div>{dayOffError ? <p role="alert">{dayOffError}</p> : null}</section>;
}

export default {
    menu: { label: "Working hours", to: "/working-hours", order: 40 },
    routes: [
        { path: "/working-hours", element: <StaffHoursList /> },
        { path: "/working-hours/:id", element: <StaffHoursDetail /> },
    ],
};
