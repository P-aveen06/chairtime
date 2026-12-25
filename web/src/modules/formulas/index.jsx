import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function FormulasPage() {
    const loadFormulas = useCallback(() => request("GET", "/formulas"), []);
    const { data: formulas = [], error: loadError, reload } = useLoad(loadFormulas, []);
    const [actionError, setActionError] = useState(null);
    const [parts, setParts] = useState([]);
    const [shade, setShade] = useState("");
    const [grams, setGrams] = useState("");

    async function addFormula(values) {
        setActionError(null);
        await request("POST", "/formulas", { name: values.name, parts });
        setParts([]);
        reload();
    }

    async function deleteFormula(formula) {
        setActionError(null);
        await request("DELETE", `/formulas/${formula.id}`);
        reload();
    }

    const columns = [
        { header: "Formula", render: (formula) => formula.name },
        { header: "Parts", render: (formula) => formula.parts.map((part) => `${part.grams} g of ${part.shade}`).join(", ") },
        { header: "Actions", render: (formula) => <ActionButton variant="danger" onClick={() => deleteFormula(formula)} onError={setActionError}>Delete {formula.name}</ActionButton> },
    ];

    return (
        <section>
            <h1>Colour formulas</h1>
            {loadError ? <p role="alert">{loadError.message}</p> : null}
            {actionError ? <p role="alert">{actionError.message}</p> : null}
            <Form initialValues={{ name: "" }} submitLabel="Save formula" onSubmit={addFormula}>
                <Field label="Formula name" name="name" required />
            </Form>
            <Field label="Shade" name="shade" value={shade} onChange={setShade} required />
            <Field label="Grams" name="grams" type="number" value={grams} onChange={setGrams} required />
            <ActionButton onClick={() => {
                if (!shade || !grams) return;
                setParts((current) => [...current, { shade, grams: Number(grams) }]);
                setShade("");
                setGrams("");
            }} onError={setActionError}>Add part</ActionButton>
            {parts.map((part, index) => <p key={`${part.shade}-${index}`}>{part.grams} g of {part.shade}</p>)}
            <DataTable columns={columns} rows={formulas} emptyText="No formulas yet" />
        </section>
    );
}

export default {
    menu: { label: "Colour formulas", to: "/formulas", order: 110 },
    routes: [{ path: "/formulas", element: <FormulasPage /> }],
};
