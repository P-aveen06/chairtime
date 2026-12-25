import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function LoyaltyPage() {
    const loadCards = useCallback(() => request("GET", "/loyalty-cards"), []);
    const { data: cards = [], error: loadError, reload } = useLoad(loadCards, []);
    const [stampDate, setStampDate] = useState("");
    const [actionError, setActionError] = useState(null);

    async function addCard(values) {
        setActionError(null);
        await request("POST", "/loyalty-cards", { holder: values.holder });
        reload();
    }

    async function stamp(card) {
        setActionError(null);
        await request("POST", `/loyalty-cards/${card.id}/stamps`, { date: stampDate });
        reload();
    }

    async function redeem(card) {
        setActionError(null);
        await request("POST", `/loyalty-cards/${card.id}/free-visits`, { date: stampDate });
        reload();
    }

    const columns = [
        { header: "Card holder", render: (card) => card.holder },
        { header: "Stamps", render: (card) => `${card.stamps} of 10 stamps` },
        { header: "Free visit", render: (card) => card.stamps >= 10 ? "Free visit ready" : "" },
        { header: "Actions", render: (card) => <>
            <ActionButton onClick={() => stamp(card)} onError={setActionError}>Stamp {card.holder}</ActionButton>
            {card.stamps >= 10 ? <ActionButton onClick={() => redeem(card)} onError={setActionError}>Use free visit {card.holder}</ActionButton> : null}
        </> },
    ];

    return <section>
        <h1>Loyalty</h1>
        <Form initialValues={{ holder: "" }} submitLabel="Add card" onSubmit={addCard} resetOnSuccess={false}>
            <Field label="Card holder" name="holder" required />
        </Form>
        <Field label="Stamp date" name="stampDate" type="date" value={stampDate} onChange={setStampDate} required />
        {loadError ? <p role="alert">{loadError.message}</p> : null}
        {actionError ? <p role="alert">{actionError.message}</p> : null}
        <DataTable columns={columns} rows={cards} emptyText="No loyalty cards yet" />
    </section>;
}

export default {
    menu: { label: "Loyalty", to: "/loyalty", order: 100 },
    routes: [{ path: "/loyalty", element: <LoyaltyPage /> }],
};
