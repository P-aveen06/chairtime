import { useState } from "react";

export default function ActionButton({ children, variant = "secondary", onClick, onError, ...buttonProps }) {
    const [pending, setPending] = useState(false);

    async function handleClick() {
        setPending(true);
        try {
            await onClick();
        } catch (failure) {
            onError(failure);
        } finally {
            setPending(false);
        }
    }

    return (
        <button type="button" className={`button ${variant}`} disabled={pending} onClick={handleClick} {...buttonProps}>
            {children}
        </button>
    );
}
