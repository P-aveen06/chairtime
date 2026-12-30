import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import Notice from "../../components/Notice.jsx";
import { dayTitle, formatDay } from "../../dates.js";
import { centsToText } from "../../format.js";
import { Link } from "react-router";
import { useLoad } from "../../hooks/use-load.js";
import MoveVisit from "./MoveVisit.jsx";

export default function VisitPage({ appointment = false } = {}) {
    const { id } = useParams();
    const navigate = useNavigate();
    const [error, setError] = useState(null);
    const loadVisit = useCallback(() => Promise.resolve(request("GET", `/bookings/${id}`)), [id]);
    const { data: visit, error: loadError, reload } = useLoad(loadVisit, [loadVisit]);

    async function changeStatus(status) {
        setError(null);
        await request("POST", `/bookings/${id}/status`, { status });
        reload();
    }

    async function cancelVisit() {
        setError(null);
        await request("POST", `/bookings/${id}/cancel`);
        reload();
    }

    const statusLabels = { booked: "Booked", arrived: "Here now", done: "Done", "no-show": "Didn't come", cancelled: "Cancelled" };
    const actions = {
        booked: <>
            <ActionButton variant="primary" onClick={() => changeStatus("arrived")} onError={setError}>Client is here</ActionButton>
            <ActionButton onClick={() => changeStatus("no-show")} onError={setError}>Client didn't come</ActionButton>
            <ActionButton variant="danger" onClick={cancelVisit} onError={setError}>Cancel this visit</ActionButton>
        </>,
        arrived: <>
            <ActionButton variant="primary" onClick={() => changeStatus("done")} onError={setError}>Visit is done</ActionButton>
            <ActionButton onClick={() => changeStatus("booked")} onError={setError}>Not here yet</ActionButton>
        </>,
        done: <ActionButton onClick={() => changeStatus("arrived")} onError={setError}>Not done yet</ActionButton>,
        "no-show": <ActionButton onClick={() => changeStatus("booked")} onError={setError}>Client came after all</ActionButton>,
    };

    if (appointment) {
        const statusLabelsForPage = { booked: "Booked", arrived: "Here now", done: "Done", "no-show": "Didn't come", cancelled: "Cancelled" };
        return <section>
            {visit ? <>
                <h1>{visit.clientName}</h1>
                <p className="lead">{visit.serviceName} with {visit.staffName} <span className="badge" data-status={visit.status}>{statusLabelsForPage[visit.status] ?? visit.status}</span></p>
                <dl className="facts card">
                    <div><dt>Day</dt><dd>{dayTitle(visit.date)}</dd></div>
                    <div><dt>Time</dt><dd>{visit.start} to {visit.end}</dd></div>
                    <div><dt>Phone</dt><dd>{visit.clientPhone}</dd></div>
                    <div><dt>Price</dt><dd>{centsToText(visit.priceCents)}, {visit.paid ? "paid" : "not paid yet"}</dd></div>
                </dl>
                <p className="link-row"><Link to={`/clients/${visit.clientId}`}>Open client</Link>{!visit.paid && visit.status !== "cancelled" ? <Link to="/payments">Take the payment</Link> : null}<Link to="/bookings">All bookings</Link></p>
            </> : null}
            <Notice>{loadError?.message}</Notice>
        </section>;
    }

    return <section><h1>Visit</h1><Notice>{error?.message}</Notice>{visit ? <>
        <p>{statusLabels[visit.status] ?? visit.status}</p>
        <div className="row-actions">{actions[visit.status] ?? null}</div>
        <h2>{visit.serviceName} with {visit.staffName}</h2>
        <p>{visit.clientName}, {formatDay(visit.date)} {visit.start} to {visit.end}</p>
        <ActionButton variant="secondary" onClick={() => navigate(`/calendar?date=${encodeURIComponent(visit.date)}`)}>Back to calendar</ActionButton>
        {visit.status === "booked" ? <MoveVisit visit={visit} onMoved={reload} /> : null}
    </> : null}</section>;
}
