import { useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import { textToCents, centsToText } from "../../format.js";

function PaymentsPage() {
    const [bookings, setBookings] = useState(null);
    const [error, setError] = useState(null);
    const [tip, setTip] = useState("");
    const [method, setMethod] = useState("card");

    async function showDay(values) {
        if (!values.date) throw new Error("date is required");
        setError(null);
        const [rows, paid] = await Promise.all([
            request("GET", `/bookings?date=${encodeURIComponent(values.date)}`),
            request("GET", `/payments?date=${encodeURIComponent(values.date)}`),
        ]);
        const paidByBooking = new Map(paid.payments.map((payment) => [payment.bookingId, payment]));
        setBookings(rows.map((booking) => ({ ...booking, payment: paidByBooking.get(booking.id) })));
    }

    async function pay(booking) {
        const tipCents = tip === "" ? 0 : textToCents(tip);
        if (!Number.isInteger(tipCents) || tipCents < 0) throw new Error("tipCents must be at least 0");
        const result = await request("POST", `/bookings/${booking.id}/payment`, { method, tipCents });
        setBookings((current) => current.map((item) => item.id === booking.id ? { ...item, payment: result } : item));
        setTip("");
    }

    const columns = [
        { header: "Client", render: (booking) => booking.clientName },
        { header: "Start", render: (booking) => booking.start },
        { header: "Payment", render: (booking) => booking.payment
            ? `Paid ${centsToText(booking.payment.totalCents)}`
            : <ActionButton onClick={() => pay(booking)} onError={setError}>Take payment from {booking.clientName} {booking.start}</ActionButton> },
    ];

    return <section>
        <h1>Payments</h1>
        <Form initialValues={{ date: "" }} submitLabel="Show day" onSubmit={showDay} resetOnSuccess={false}>
            <Field label="Day" name="date" type="date" />
        </Form>
        {error ? <p role="alert">{error.message}</p> : null}
        {bookings !== null ? <>
            <Field label="Tip" name="tip" value={tip} onChange={setTip} />
            <ChoiceField label="Payment method" name="method" choices={[{ value: "cash", label: "Cash" }, { value: "card", label: "Card" }]} value={method} onChange={setMethod} />
            <DataTable columns={columns} rows={bookings} emptyText="Nothing to pay on this day" />
        </> : null}
    </section>;
}

export default { menu: { label: "Payments", to: "/payments", order: 50 }, routes: [{ path: "/payments", element: <PaymentsPage /> }] };
