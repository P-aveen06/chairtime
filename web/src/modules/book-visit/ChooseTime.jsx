import { useCallback, useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import Notice from "../../components/Notice.jsx";
import { addDays, dayParts, formatDay, formatWeek, mondayOf, todayText } from "../../dates.js";
import { useLoad } from "../../hooks/use-load.js";
import { visitAddress } from "./visit-address.js";

export default function ChooseTime({ choices }) {
    const [week, setWeek] = useState(() => mondayOf(choices.date || todayText()));
    const [error, setError] = useState(null);
    const loadDays = useCallback(() => Promise.resolve(request("GET", `/staff/${choices.staff}/free-days?serviceId=${choices.service}&from=${week}&days=7`)), [choices.staff, choices.service, week]);
    const { data: days = [], error: loadError } = useLoad(loadDays, [loadDays]);
    const loadSlots = useCallback(() => choices.date ? Promise.resolve(request("GET", `/staff/${choices.staff}/open-slots?date=${choices.date}&serviceId=${choices.service}`)) : Promise.resolve([]), [choices.staff, choices.service, choices.date]);
    const { data: openSlots = [] } = useLoad(loadSlots, [loadSlots]);
    const nextWeek = (date) => visitAddress(choices, { date, start: "" });
    const handleError = (failure) => setError(failure.message);
    return <>
        <h2>When?</h2>
        <Notice>{error ?? loadError?.message}</Notice>
        <div className="week-bar">
            <ActionButton onClick={() => setWeek((value) => addDays(value, -7))} onError={handleError}>Previous week</ActionButton>
            <p>{formatWeek(week)}</p>
            <ActionButton onClick={() => setWeek((value) => addDays(value, 7))} onError={handleError}>Next week</ActionButton>
        </div>
        <ul className="book-days">
            {days.map((day) => {
                const parts = dayParts(day.date);
                const open = day.state === "open";
                let label = "closed";
                if (open) label = `${day.count} free`;
                else if (day.state === "full") label = "full";
                const content = <><span>{parts.short.slice(0, 3)}</span><strong>{parts.number}</strong><span>{label}</span></>;
                return <li key={day.date}>{open ? <Link className="book-day" aria-current={choices.date === day.date ? "date" : undefined} to={nextWeek(day.date)}>{content}</Link> : <span className="book-day">{content}</span>}</li>;
            })}
        </ul>
        {!choices.date ? <p>Choose a day to see the free times.</p> : <>
            <h3>{openSlots.length ? "Free times on" : "No free times on"} {formatDay(choices.date)}</h3>
            {openSlots.length ? <ul className="book-times">{openSlots.map((start) => <li key={start}><Link className="book-time" to={visitAddress(choices, { start })}>{start}</Link></li>)}</ul> : null}
        </>}
    </>;
}
