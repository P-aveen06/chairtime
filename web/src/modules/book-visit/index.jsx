import { useCallback, useState } from "react";
import { Link, useLocation } from "react-router";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import { centsToText } from "../../format.js";
import { useLoad } from "../../hooks/use-load.js";
import ChooseCards from "./ChooseCards.jsx";
import ChooseTime from "./ChooseTime.jsx";
import ChooseClient from "./ChooseClient.jsx";
import { addMinutes, formatDay } from "../../dates.js";
import { readChosen, visitAddress } from "./visit-address.js";

const steps = ["Service", "Person", "Time", "Client", "Check"];
const staffColumns = [{ header: "Staff", render: (item) => item.name }];

function BookingSteps({ openIndex, stepLink, timeDone, showCheck }) {
    const visibleSteps = showCheck ? steps : steps.slice(0, 4);
    return <ol className="book-steps">{visibleSteps.map((name, index) => {
        const done = index < openIndex || (index === 2 && timeDone);
        const label = <><span aria-hidden="true">{index + 1}</span>{name}</>;
        return <li key={name} data-done={String(done)} aria-current={index === openIndex ? "step" : undefined}>
            {done ? <Link aria-label={`${index + 1}${name}`} to={stepLink(index)}>{label}</Link> : label}
        </li>;
    })}</ol>;
}

function ServiceStep({ serviceError, services, choices, staffEmpty }) {
    return <><h2>What will it be?</h2>{serviceError ? <p role="alert">{serviceError.message}</p> : null}
        {services.length === 0 ? <DataTable columns={[{ header: "Service", render: (item) => item.name }]} rows={services} emptyText="No services yet" emptyHint="Add what you offer on the Services page first." /> : <ChooseCards items={services} to={(item) => visitAddress(choices, { service: String(item.id), staff: "", date: "", start: "", client: "" })} renderDetails={(item) => <><span>{item.minutes} min</span><span>{centsToText(item.priceCents)}</span></>} />}{staffEmpty}</>;
}

function PersonStep({ staffError, staff, choices, staffEmpty }) {
    return <><h2>With whom?</h2>{staffError ? <p role="alert">{staffError.message}</p> : null}{staffEmpty ?? <ChooseCards items={staff} to={(item) => visitAddress(choices, { staff: String(item.id), date: "", start: "", client: "" })} renderDetails={(item) => <span>{item.title}</span>} />}</>;
}

function StepContent({ openIndex, serviceError, staffError, services, staff, clients, choices, staffEmpty, reloadClients }) {
    if (openIndex === 0) return <ServiceStep serviceError={serviceError} services={services} choices={choices} staffEmpty={staffEmpty} />;
    if (openIndex === 1) return <PersonStep staffError={staffError} staff={staff} choices={choices} staffEmpty={staffEmpty} />;
    if (openIndex === 2) return <><ChooseTime choices={choices} />{!choices.date ? <p>Choose the rest on the <Link to="/bookings">Bookings page</Link>.</p> : null}</>;
    if (openIndex === 3) return <ChooseClient clients={clients} choices={choices} reload={reloadClients} />;
    return <><h2>Check</h2><p>Choose the rest on the <Link to="/bookings">Bookings page</Link>.</p></>;
}

function getOpenIndex(service, person, chosen, client) {
    if (!service) return 0;
    if (!person) return 1;
    if (!chosen.date || !chosen.start) return 2;
    return client ? 4 : 3;
}

function makeStepLink(choices) {
    return (index) => {
        const retained = {};
        for (const name of ["service", "staff", "date", "start", "client"].slice(0, index === 2 ? 3 : index)) retained[name] = choices[name];
        return visitAddress({}, retained);
    };
}

function BookingPage() {
    const location = useLocation();
    const chosen = readChosen(new URLSearchParams(location.search));
    const loadServices = useCallback(() => request("GET", "/services"), []);
    const loadStaff = useCallback(() => request("GET", "/staff"), []);
    const loadClients = useCallback(() => request("GET", "/clients"), []);
    const { data: services = [], error: serviceError } = useLoad(loadServices, []);
    const { data: staff = [], error: staffError } = useLoad(loadStaff, []);
    const { data: loadedClients = [] } = useLoad(loadClients, []);
    const [refreshedClients, setRefreshedClients] = useState(null);
    const clients = refreshedClients ?? loadedClients;
    const reloadClients = useCallback(async () => {
        const currentClients = await request("GET", "/clients");
        setRefreshedClients(currentClients);
        return currentClients;
    }, []);
    const service = services.find((item) => String(item.id) === chosen.service);
    const person = staff.find((item) => String(item.id) === chosen.staff);
    const client = clients.find((item) => String(item.id) === chosen.client) ?? (String(location.state?.selectedClient?.id) === chosen.client ? location.state.selectedClient : undefined);
    const choices = { ...chosen, service: service ? chosen.service : "", staff: person ? chosen.staff : "", client: client ? chosen.client : "" };
    const openIndex = getOpenIndex(service, person, chosen, client);
    const stepLink = makeStepLink(choices);

    const staffEmpty = staff.length === 0 ? <DataTable columns={staffColumns} rows={staff} emptyText="No staff yet" emptyHint="Add the people who work here on the Staff page first." /> : null;
    return (
        <section>
            <h1>Book a visit</h1>
            <BookingSteps openIndex={openIndex} stepLink={stepLink} timeDone={Boolean(chosen.date && chosen.start)} showCheck={Boolean(chosen.date && chosen.start)} />
            <div className="with-side">
                <div className="card">
                    <StepContent openIndex={openIndex} serviceError={serviceError} staffError={staffError} services={services} staff={staff} clients={clients} choices={choices} staffEmpty={staffEmpty} reloadClients={reloadClients} />
                </div>
                <aside className="card visit-summary">
                    <h2>Your visit</h2>
                    {!service ? <p>Nothing chosen yet</p> : <>
                        <p><strong>{service.name}</strong>20 min</p>
                        {person ? <p><strong>{person.name}</strong>{person.title}</p> : null}
                        {client ? <p><strong>{client.name}</strong>{client.phone}</p> : null}
                        {chosen.date && chosen.start ? <p><strong>{formatDay(chosen.date)}</strong>{chosen.start} to {addMinutes(chosen.start, service.minutes)}</p> : null}
                        <p className="visit-total"><span>Total</span><strong>{centsToText(service.priceCents)}</strong></p>
                    </>}
                </aside>
            </div>
        </section>
    );
}

export default { routes: [{ path: "/book", element: <BookingPage /> }] };
