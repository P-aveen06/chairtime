import { useId } from "react";
import { useFormBinding } from "./form-context.js";

export default function Field({ label, name, type = "text", value, onChange, required = false, suggestions, inputMode }) {
    const id = useId();
    const field = useFormBinding(name, value, onChange);
    const hintId = `${id}-hint`;
    const listId = `${id}-suggestions`;
    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                name={name}
                type={type}
                value={field.value ?? ""}
                required={required}
                aria-describedby={required ? hintId : undefined}
                inputMode={inputMode}
                list={suggestions ? listId : undefined}
                onChange={(event) => field.onChange(event.target.value)}
            />
            {required ? (
                <span id={hintId} className="hint">
                    Required
                </span>
            ) : null}
            {suggestions ? (
                <datalist id={listId}>
                    {suggestions.map((suggestion) => (
                        <option key={suggestion} value={suggestion} />
                    ))}
                </datalist>
            ) : null}
        </div>
    );
}
