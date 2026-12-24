import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { dayTitle } from "../../dates.js";

const STATUS_LABELS = { booked: "Booked", arrived: "Here now", done: "Done", "no-show": "Didn't come", cancelled: "Cancelled" };

export default function VisitPage() {
    const { id } = useParams();
    const loadVisit = () => request("GET", `/bookings/${id}`);
    const { data: visit, error } = useLoad(loadVisit, [id]);
    if (!visit) return <Notice>{error?.message}</Notice>;
    const paymentText = visit.paid ? "paid" : "not paid yet";
    return <section>
        <h1>{visit.clientName}</h1>
        <p className="lead">{visit.serviceName} with {visit.staffName} <span className="badge" data-status={visit.status}>{STATUS_LABELS[visit.status]}</span></p>
        <dl className="facts card">
            <div><dt>Day</dt><dd>{dayTitle(visit.date)}</dd></div>
            <div><dt>Time</dt><dd>{visit.start} to {visit.end}</dd></div>
            <div><dt>Phone</dt><dd>{visit.clientPhone}</dd></div>
            <div><dt>Price</dt><dd>{(visit.priceCents / 100).toFixed(2)}, {paymentText}</dd></div>
        </dl>
        <p className="link-row">
            <Link to={`/clients/${visit.clientId}`}>Open client</Link>
            {!visit.paid && visit.status !== "cancelled" ? <Link to="/payments">Take the payment</Link> : null}
            <Link to="/bookings">All bookings</Link>
        </p>
    </section>;
}
