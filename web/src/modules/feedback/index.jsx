import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import BarChart from "../../components/BarChart.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { useLoad } from "../../hooks/use-load.js";

function FeedbackPage() {
    const loadFeedback = useCallback(() => request("GET", "/feedback"), []);
    const loadSummary = useCallback(() => request("GET", "/feedback/summary"), []);
    const { data: feedback = [], error: loadError, reload } = useLoad(loadFeedback, []);
    const { data: summary, error: summaryError, reload: reloadSummary } = useLoad(loadSummary, []);
    const [actionError, setActionError] = useState(null);

    async function saveFeedback(values) {
        setActionError(null);
        await request("POST", "/feedback", {
            date: values.date,
            comment: values.comment,
            score: Number(values.score),
        });
        reload();
        reloadSummary();
    }

    async function deleteFeedback(item) {
        setActionError(null);
        await request("DELETE", `/feedback/${item.id}`);
        reload();
        reloadSummary();
    }

    const columns = [
        { header: "Visit date", render: (item) => item.date },
        { header: "Comment", render: (item) => item.comment || "" },
        { header: "Score", render: (item) => `${item.score} out of 5` },
        { header: "ID", render: (item) => item.id },
        { header: "Actions", render: (item) => <ActionButton variant="danger" onClick={() => deleteFeedback(item)} onError={setActionError}>Delete feedback {item.id}</ActionButton> },
    ];

    return (
        <section>
            <h1>Feedback</h1>
            <Form initialValues={{ date: "", comment: "", score: 5 }} submitLabel="Save feedback" onSubmit={saveFeedback} resetOnSuccess={false}>
                <Field label="Visit date" name="date" type="date" required />
                <Field label="Comment" name="comment" />
                <ChoiceField label="Rating" name="score" choices={[1, 2, 3, 4, 5].map((score) => ({ value: score, label: `${score} ${score === 1 ? "star" : "stars"}` }))} />
            </Form>
            {loadError ? <p role="alert">{loadError.message}</p> : null}
            {summaryError ? <p role="alert">{summaryError.message}</p> : null}
            {actionError ? <p role="alert">{actionError.message}</p> : null}
            {summary && summary.count > 0 ? <>
                <p>Average: {Number(summary.average).toFixed(1)} out of 5</p>
                <p>{summary.count} {summary.count === 1 ? "answer" : "answers"}</p>
                <BarChart label="Feedback scores" items={[5, 4, 3, 2, 1].map((score) => ({ label: `${score} ${score === 1 ? "star" : "stars"}`, value: summary.scores.find((item) => item.score === score)?.count ?? 0 }))} />
            </> : null}
            <DataTable columns={columns} rows={feedback} emptyText="No feedback yet" />
        </section>
    );
}

export default {
    menu: { label: "Feedback", to: "/feedback", order: 70 },
    routes: [{ path: "/feedback", element: <FeedbackPage /> }],
};
