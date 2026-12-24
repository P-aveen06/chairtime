import { Link } from "react-router";
import { minutesOf } from "../../dates.js";

function statusText(visit) {
    if (visit.status === "arrived") return "Here now";
    if (visit.status === "done") return "Done";
    if (visit.status === "no-show") return "Didn't come";
    if (visit.paid) return "Paid";
    return null;
}

export default function PersonColumn({ person, firstHour }) {
    const initials = person.name.split(/\s+/).map((part) => part[0]).join("");
    return <section className="calendar-person">
        <header>
            <span className="initials" data-tone={person.id % 4}>{initials}</span>
            <div><h2>{person.name}</h2><p>{person.title}, {person.start || "09:00"} to {person.end || "17:00"}</p></div>
        </header>
        <div className="calendar-day">
            {person.visits.map((visit) => {
                const status = statusText(visit);
                return <Link key={visit.id} className="visit" data-tone={visit.serviceId % 4} to={`/bookings/${visit.id}`} style={{ "--from": minutesOf(visit.start) - firstHour * 60, "--length": minutesOf(visit.end) - minutesOf(visit.start) }}>
                    <strong>{visit.clientName}</strong><br />{visit.start} {visit.serviceName}{status ? <em>{status}</em> : null}
                </Link>;
            })}
        </div>
    </section>;
}
