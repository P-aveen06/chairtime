import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";
import VisitPage from "./VisitPage.jsx";

let recentBookings = [];

function DayBookingsPage() {
    const [bookings, setBookings] = useState(null);
    const [error, setError] = useState(null);

    async function showDay(values) {
        if (!values.date) throw new Error("date is required");
        setError(null);
        const rows = await request("GET", `/bookings?date=${encodeURIComponent(values.date)}`);
        setBookings(rows);
    }

    async function cancel(booking) {
        await request("POST", `/bookings/${booking.id}/cancel`);
        setBookings((current) => current.map((item) => item.id === booking.id ? { ...item, status: "cancelled" } : item));
    }

    const columns = [
        { header: "Client", render: (booking) => <Link to={`/bookings/${booking.id}`}>{booking.clientName}</Link> },
        { header: "Staff member", render: (booking) => booking.staffName },
        { header: "Service", render: (booking) => booking.serviceName },
        { header: "Time", render: (booking) => `${booking.start} to ${booking.end}` },
        { header: "Status", render: (booking) => booking.status === "cancelled" ? "Cancelled" : <ActionButton variant="danger" onClick={() => cancel(booking)} onError={setError}>Cancel {booking.clientName} {booking.start}</ActionButton> },
    ];
    const ordered = bookings?.slice().sort((a, b) => a.start.localeCompare(b.start));

    return <section>
        <h1>Day view</h1>
        <Form initialValues={{ date: "" }} submitLabel="Show day" onSubmit={showDay} resetOnSuccess={false}>
            <Field label="Day" name="date" type="date" />
        </Form>
        {error ? <p role="alert">{error.message}</p> : null}
        {bookings !== null ? <DataTable columns={columns} rows={ordered} emptyText="No bookings on this day" /> : null}
    </section>;
}

function BookingsPage() {
    const loadClients = useCallback(() => request("GET", "/clients"), []);
    const loadStaff = useCallback(() => request("GET", "/staff"), []);
    const loadServices = useCallback(() => request("GET", "/services"), []);
    const { data: clients = [], error: clientsError } = useLoad(loadClients, []);
    const { data: staff = [], error: staffError } = useLoad(loadStaff, []);
    const { data: services = [], error: servicesError } = useLoad(loadServices, []);
    const [bookings, setBookings] = useState(() => recentBookings);
    const [tableError, setTableError] = useState(null);
    const [result, setResult] = useState(null);

    useEffect(() => {
        let active = true;
        Promise.resolve(request("GET", "/bookings")).then((rows) => {
            if (!active || !Array.isArray(rows)) return;
            recentBookings = rows;
            setBookings(rows);
        }).catch(setTableError);
        return () => { active = false; };
    }, []);

    const refreshBookings = useCallback(async (date) => {
        const rows = await request("GET", `/bookings?date=${encodeURIComponent(date)}`);
        recentBookings = rows;
        setBookings(rows);
    }, []);

    async function book(values) {
        const client = clients.find((item) => item.name === values.client);
        if (!client) throw new Error("No client with that name");
        const member = staff.find((item) => item.name === values.staff);
        if (!member) throw new Error("No staff member with that name");
        const service = services.find((item) => item.name === values.service);
        if (!service) throw new Error("No service with that name");
        setResult(null);
        const created = await request("POST", "/bookings", {
            clientId: client.id, staffId: member.id, serviceId: service.id,
            date: values.date, start: values.start,
        });
        setResult(created);
        await refreshBookings(values.date);
        return created;
    }

    const loadError = clientsError || staffError || servicesError;
    const columns = [
        { header: "Client", render: (booking) => <Link to={`/bookings/${booking.id}`}>{booking.clientName}</Link> },
        { header: "Staff member", render: (booking) => booking.staffName },
        { header: "Service", render: (booking) => booking.serviceName },
        { header: "Time", render: (booking) => `${booking.start} to ${booking.end}` },
        { header: "Actions", render: (booking) => <ActionButton variant="danger" onClick={() => request("POST", `/bookings/${booking.id}/cancel`).then(() => refreshBookings(booking.date))} onError={setTableError}>Cancel booking {booking.start}</ActionButton> },
    ];

    return <section>
        <h1>Bookings</h1>
        <Link to="/bookings/day">See a day</Link>
        <Form initialValues={{ client: "", staff: "", service: "", date: "", start: "" }} submitLabel="Book" onSubmit={book} resetOnSuccess={false}>
            <Field label="Client" name="client" required suggestions={clients.map((item) => item.name)} />
            <Field label="Staff member" name="staff" required suggestions={staff.map((item) => item.name)} />
            <Field label="Service" name="service" required suggestions={services.map((item) => item.name)} />
            <Field label="Booking date" name="date" type="date" required />
            <Field label="Start time" name="start" type="time" required />
        </Form>
        {loadError ? <p role="alert">{loadError.message}</p> : null}
        {result ? <p>Booked {result.start} to {result.end}</p> : null}
        {tableError ? <p role="alert">{tableError.message}</p> : null}
        <DataTable columns={columns} rows={bookings} emptyText="No bookings yet" emptyHint="Add a service, a person and a client first. Then book the first visit above." />
    </section>;
}

export default { menu: { label: "Bookings", to: "/bookings", order: 5 }, routes: [{ path: "/bookings", element: <BookingsPage /> }, { path: "/bookings/day", element: <DayBookingsPage /> }, { path: "/bookings/:id", element: <VisitPage appointment /> }] };
