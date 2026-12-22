import { useFormBinding } from "./form-context.js";

export default function CheckboxField({ label, name, value, onChange }) {
    const field = useFormBinding(name, value, onChange);
    return (
        <label className="checkbox">
            <input
                type="checkbox"
                name={name}
                checked={field.value === true}
                onChange={(event) => field.onChange(event.target.checked)}
            />
            {label}
        </label>
    );
}
