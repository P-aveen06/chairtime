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

    async function markHere() {
        try {
            await request("POST", `/bookings/${id}/status`, { status: "arrived" });
            reload();
        } catch (nextError) { setError(nextError); }
    }

    return <section><h1>Visit</h1><Notice>{error?.message}</Notice>{visit ? <>
        <h2>{visit.serviceName} with {visit.staffName}</h2>
        <p>{visit.clientName}, {formatDay(visit.date)} {visit.start} to {visit.end}</p>
        {visit.status === "booked" ? <ActionButton onClick={markHere} onError={setError}>Client is here</ActionButton> : null}
        <ActionButton variant="secondary" onClick={() => navigate(`/calendar?date=${encodeURIComponent(visit.date)}`)}>Back to calendar</ActionButton>
        {visit.status === "booked" ? <MoveVisit visit={visit} onMoved={reload} /> : null}
    </> : null}</section>;
}
