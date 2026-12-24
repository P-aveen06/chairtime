import { Link } from "react-router";
import { minutesOf } from "../../dates.js";

function statusText(visit) {
    if (visit.status === "arrived") return "Here now";
    if (visit.status === "done") return "Done";
    if (visit.status === "no-show") return "Didn't come";
    if (visit.paid) return "Paid";
    return null;
}

export default function PersonColumn({ person, firstHour, lastHour }) {
    const initials = person.name.split(/\s+/).map((part) => part[0]).join("");
    const working = person.working ?? Boolean(person.start && person.end);
    let label = "not working";
    if (person.dayOff) label = "day off";
    else if (working) label = `${person.start} to ${person.end}`;
    const dayStart = firstHour * 60;
    const dayEnd = lastHour * 60;
    const closed = working ? [
        { from: dayStart, to: minutesOf(person.start) },
        { from: minutesOf(person.end), to: dayEnd },
    ].filter((block) => block.to > block.from) : [{ from: dayStart, to: dayEnd }];
    return <section className="calendar-person">
        <header>
            <span className="initials" data-tone={person.id % 4}>{initials}</span>
            <div><h2>{person.name}</h2><p>{person.title}, {label}</p></div>
        </header>
        <div className="calendar-day">
            {closed.map((block, index) => <span key={index} className="closed" style={{ "--from": block.from - dayStart, "--length": block.to - block.from }} />)}
            {person.visits.map((visit) => {
                const status = statusText(visit);
                return <Link key={visit.id} className="visit" data-tone={visit.serviceId % 4} to={`/bookings/${visit.id}`} style={{ "--from": minutesOf(visit.start) - firstHour * 60, "--length": minutesOf(visit.end) - minutesOf(visit.start) }}>
                    <strong>{visit.clientName}</strong><br />{visit.start} {visit.serviceName}{status ? <em>{status}</em> : null}
                </Link>;
            })}
        </div>
    </section>;
}
