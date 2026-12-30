import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import Notice from "../../components/Notice.jsx";
import { formatDay } from "../../dates.js";
import { useLoad } from "../../hooks/use-load.js";
import MoveVisit from "./MoveVisit.jsx";

export default function VisitPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [error, setError] = useState(null);
    const loadVisit = useCallback(() => Promise.resolve(request("GET", `/bookings/${id}`)), [id]);
    const { data: visit, reload } = useLoad(loadVisit, [loadVisit]);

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

    return <section><h1>Visit</h1><Notice>{error?.message}</Notice>{visit ? <>
        <h2>{visit.serviceName} with {visit.staffName}</h2>
        <p>{visit.clientName}, {formatDay(visit.date)} {visit.start} to {visit.end}</p>
        <p>{statusLabels[visit.status] ?? visit.status}</p>
        <div className="row-actions">{actions[visit.status] ?? null}</div>
        <ActionButton variant="secondary" onClick={() => navigate(`/calendar?date=${encodeURIComponent(visit.date)}`)}>Back to calendar</ActionButton>
        {visit.status === "booked" ? <MoveVisit visit={visit} onMoved={reload} /> : null}
    </> : null}</section>;
}
