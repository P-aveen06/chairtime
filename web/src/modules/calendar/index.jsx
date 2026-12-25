import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Notice from "../../components/Notice.jsx";
import { Link } from "react-router";
import { addDays, formatDay, minutesOf, todayText } from "../../dates.js";
import { centsToText } from "../../format.js";
import PersonColumn from "./PersonColumn.jsx";
import { useLoad } from "../../hooks/use-load.js";

function CalendarPage() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const selected = params.get("date") || todayText();
    const loadDay = useCallback(() => request("GET", `/calendar/day?date=${encodeURIComponent(selected)}`), [selected]);
    const { data: day, error } = useLoad(loadDay, [loadDay]);
    const people = day?.staff || [];
    const times = people.flatMap((person) => [person.start, person.end, ...person.visits.flatMap((visit) => [visit.start, visit.end])]).filter(Boolean).map(minutesOf);
    const earliest = times.length ? Math.min(...times) : 9 * 60;
    const firstHour = Math.min(9, Math.floor(earliest / 60));
    const lastHour = Math.max(18 * 60, ...(times.length ? times : [18 * 60]));
    const hours = Math.max(9, Math.ceil(lastHour / 60)) - firstHour + 1;
    return <section>
        <h1>{formatDay(selected)}</h1>
        {day ? <p className="day-numbers"><span><strong>{day.visitCount}</strong> {day.visitCount === 1 ? "visit" : "visits"}</span><span><strong>{centsToText(day.expectedCents)}</strong> expected</span><span><strong>{day.hereCount}</strong> here now</span></p> : null}
        <Notice>{error?.message}</Notice>
        <div className="calendar-bar">
            <Link className="button secondary" to={`/calendar?date=${encodeURIComponent(addDays(selected, -1))}`}>Previous day</Link>
            <Link className="button secondary" to="/calendar">Today</Link>
            <Link className="button secondary" to={`/calendar?date=${encodeURIComponent(addDays(selected, 1))}`}>Next day</Link>
            <Field label="Day to show" name="date" type="date" value={selected} onChange={(date) => { void navigate(`/calendar?date=${encodeURIComponent(date)}`); }} />
            <Link className="button primary" to={`/book?date=${encodeURIComponent(selected)}`}>Book on this day</Link>
        </div>
        {day && people.length === 0 ? <DataTable columns={[]} rows={[]} emptyText="No staff yet" emptyHint="Add the people who work here on the Staff page. Each one gets a column." /> : null}
        {day && people.length > 0 ? <div className="calendar" style={{ "--people": people.length, "--hours": hours }}>
            <div className="calendar-hours" aria-hidden="true">{Array.from({ length: hours }, (_, index) => <span key={index}>{String(firstHour + index).padStart(2, "0")}:00</span>)}</div>
            {people.map((person) => <PersonColumn key={person.id} person={person} firstHour={firstHour} lastHour={firstHour + hours} />)}
        </div> : null}
    </section>;
}

function VisitPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [visit, setVisit] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => { request("GET", `/bookings/${id}`).then(setVisit).catch(setError); }, [id]);
    async function markHere() {
        try {
            const updated = await request("POST", `/bookings/${id}/status`, { status: "arrived" });
            setVisit(updated);
        } catch (nextError) { setError(nextError); }
    }
    return <section><h1>Visit</h1><Notice>{error?.message}</Notice>{visit ? <><h2>{visit.serviceName} with {visit.staffName}</h2><p>{visit.clientName}, {visit.start}</p>{visit.status === "booked" ? <ActionButton onClick={markHere} onError={setError}>Client is here</ActionButton> : null}<ActionButton variant="secondary" onClick={() => navigate(`/calendar?date=${encodeURIComponent(visit.date)}`)}>Back to calendar</ActionButton></> : null}</section>;
}

export default { menu: { label: "Calendar", to: "/calendar", order: 1 }, routes: [{ path: "/calendar", element: <CalendarPage /> }, { path: "/bookings/:id", element: <VisitPage /> }] };
