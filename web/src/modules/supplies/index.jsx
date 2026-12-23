import { useCallback } from "react";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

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
        { header: "Supply", render: (supply) => supply.name },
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
            <DataTable columns={columns} rows={supplies} emptyText="No supplies yet" />
        </section>
    );
}

export default {
    menu: { label: "Supplies", to: "/supplies", order: 80 },
    routes: [{ path: "/supplies", element: <SuppliesPage /> }],
};
