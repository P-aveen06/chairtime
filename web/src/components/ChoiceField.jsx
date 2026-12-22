import { useFormBinding } from "./form-context.js";

export default function ChoiceField({ label, name, choices, value, onChange }) {
    const field = useFormBinding(name, value, onChange);
    return (
        <fieldset className="choice-field">
            <legend>{label}</legend>
            {choices.map((choice) => (
                <label key={choice.value} className="choice">
                    <input
                        type="radio"
                        name={name}
                        value={choice.value}
                        checked={field.value === choice.value}
                        onChange={() => field.onChange(choice.value)}
                    />
                    {choice.label}
                </label>
            ))}
        </fieldset>
    );
}
