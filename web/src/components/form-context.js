import { createContext, useContext } from "react";

export const FormContext = createContext(null);

export function useFormBinding(name, value, onChange) {
    const form = useContext(FormContext);
    if (form === null) {
        return { value, onChange };
    }
    return { value: form.values[name], onChange: (next) => form.setValue(name, next) };
}
