import { useState } from "react";
import { FormContext } from "./form-context.js";
import Notice from "./Notice.jsx";

export default function Form({ initialValues, children, submitLabel, onSubmit, onCancel, resetOnSuccess = true }) {
    const [values, setValues] = useState(initialValues);
    const [error, setError] = useState(null);
    const [sending, setSending] = useState(false);

    function setValue(name, value) {
        setValues((current) => ({ ...current, [name]: value }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setError(null);
        setSending(true);
        try {
            await onSubmit(values);
            if (resetOnSuccess) setValues(initialValues);
        } catch (failure) {
            setError(failure.message);
        } finally {
            setSending(false);
        }
    }

    return (
        <form className="form" noValidate onSubmit={handleSubmit}>
            <FormContext.Provider value={{ values, setValue }}>
                {typeof children === "function" ? children(values) : children}
            </FormContext.Provider>
            <Notice>{error}</Notice>
            <div className="form-actions">
                <button type="submit" className="button primary" disabled={sending}>
                    {submitLabel}
                </button>
                {onCancel ? (
                    <button type="button" className="button secondary" onClick={onCancel}>
                        Cancel
                    </button>
                ) : null}
            </div>
        </form>
    );
}
