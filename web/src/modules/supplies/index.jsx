import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function SupplyPage() {
    const { id } = useParams();
    const [actionError, setActionError] = useState(null);
    const loadSupply = useCallback(async () => {
        const supplies = await request("GET", "/supplies");
        return supplies.find((supply) => String(supply.id) === id);
    }, [id]);
    const loadChanges = useCallback(() => request("GET", `/supplies/${id}/changes`), [id]);
    const { data: supply, error: supplyError, reload: reloadSupply } = useLoad(loadSupply, [id]);
    const { data: changes = [], error: changesError, reload: reloadChanges } = useLoad(loadChanges, [id]);

    async function record(values, direction) {
        setActionError(null);
        await request("POST", `/supplies/${id}/changes`, {
            change: Number(values.amount) * direction,
            date: values.date,
        });
        reloadSupply();
        reloadChanges();
    }

    const columns = [
        { header: "Change", render: (change) => change.change > 0 ? `+${change.change}` : String(change.change) },
        { header: "Date", render: (change) => change.date },
    ];

    return (
        <section>
            {supply ? <><h1>{supply.name}</h1><p>{supply.amount} {supply.unit} left</p></> : null}
            {supplyError ? <p role="alert">{supplyError.message}</p> : null}
            {changesError ? <p role="alert">{changesError.message}</p> : null}
            {actionError ? <p role="alert">{actionError.message}</p> : null}
            <Form initialValues={{ amount: "", date: "" }} submitLabel="Take out" onSubmit={(values) => record(values, -1)} resetOnSuccess={false}>
                {(values) => <>
                    <Field label="How many" name="amount" type="number" required />
                    <Field label="Date" name="date" type="date" required />
                    <ActionButton onClick={() => record(values, 1)} onError={setActionError}>Refill</ActionButton>
                </>}
            </Form>
            <DataTable columns={columns} rows={changes} emptyText="No changes yet" />
        </section>
    );
}

function SuppliesPage() {
    const loadSupplies = useCallback(() => request("GET", "/supplies"), []);
    const { data: supplies = [], error: loadError, reload } = useLoad(loadSupplies, []);

    async function addSupply(values) {
        await request("POST", "/supplies", {
            name: values.name,
            unit: values.unit,
            amount: Number(values.amount),
            lowest: Number(values.lowest),
        });
        reload();
    }

    const columns = [
        { header: "Supply", render: (supply) => <Link to={`/supplies/${supply.id}`}>{supply.name}</Link> },
        { header: "Amount", render: (supply) => `${supply.amount} ${supply.unit}` },
        { header: "Stock", render: (supply) => Number(supply.amount) <= Number(supply.lowest) ? "Order soon" : "" },
    ];

    return (
        <section>
            <h1>Supplies</h1>
            <Form initialValues={{ name: "", unit: "", amount: "", lowest: "" }} submitLabel="Add supply" onSubmit={addSupply}>
                <Field label="Supply name" name="name" required />
                <Field label="Unit" name="unit" required />
                <Field label="Amount" name="amount" type="number" required />
                <Field label="Lowest" name="lowest" type="number" required />
            </Form>
            {loadError ? <p role="alert">{loadError.message}</p> : null}
            <DataTable columns={columns} rows={supplies} emptyText="No supplies yet" emptyHint="Add what you use up, such as shampoo or gloves." />
        </section>
    );
}

export default {
    menu: { label: "Supplies", to: "/supplies", order: 80 },
    routes: [
        { path: "/supplies", element: <SuppliesPage /> },
        { path: "/supplies/:id", element: <SupplyPage /> },
    ],
};
