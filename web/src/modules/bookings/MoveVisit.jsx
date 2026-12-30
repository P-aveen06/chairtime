import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import Field from "../../components/Field.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

export default function MoveVisit({ visit, onMoved }) {
    const [date, setDate] = useState(visit.date);
    const [staffId, setStaffId] = useState(String(visit.staffId));
    const [error, setError] = useState(null);
    const loadStaff = useCallback(() => Promise.resolve(request("GET", "/staff")).then((people) => people || []), []);
    const { data: staff = [] } = useLoad(loadStaff, []);
    const loadSlots = useCallback(() => {
        if (!date) return Promise.resolve([]);
        return Promise.resolve(request("GET", `/staff/${staffId}/open-slots?date=${encodeURIComponent(date)}&serviceId=${visit.serviceId}&movingId=${visit.id}`)).then((times) => times || []);
    }, [date, staffId, visit.id, visit.serviceId]);
    const { data: slots = [] } = useLoad(loadSlots, [date, staffId, visit.id, visit.serviceId]);

    async function move(start) {
        setError(null);
        try {
            await request("POST", `/bookings/${visit.id}/move`, { date, start, staffId: Number(staffId) });
            await onMoved();
        } catch (nextError) {
            setError(nextError);
        }
    }

    return <div className="card move-visit">
        <h2>Move this visit</h2>
        <Notice>{error?.message}</Notice>
        <Field label="New day" name="date" type="date" value={date} onChange={setDate} />
        <Field label="With" name="person" value={staff.find((person) => String(person.id) === staffId)?.name || visit.staffName} suggestions={staff.map((person) => person.name)} onChange={(name) => {
            const selected = staff.find((person) => person.name === name);
            if (selected) setStaffId(String(selected.id));
        }} />
        <h3>Free times</h3>
        <div className="times">
            {slots.length ? slots.map((start) => <ActionButton key={start} aria-label={`Move to ${start}`} onClick={() => move(start)} onError={setError}><span className="visually-hidden">Move to</span>{start}</ActionButton>) : <p>No free times on this day.</p>}
        </div>
    </div>;
}
