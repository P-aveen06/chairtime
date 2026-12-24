import { useLayoutEffect, useState } from "react";

const storageKey = "chairtime.colors";
const choices = ["light", "dark", "auto"];

function readChoice() {
    try {
        const saved = window.localStorage.getItem(storageKey);
        return choices.includes(saved) ? saved : "auto";
    } catch {
        return "auto";
    }
}

export default function ColorSwitch() {
    const [color, setColor] = useState(readChoice);

    useLayoutEffect(() => {
        document.documentElement.dataset.colors = color;
    }, [color]);

    function choose(nextColor) {
        setColor(nextColor);
        try {
            window.localStorage.setItem(storageKey, nextColor);
        } catch {
            // Keep the in-memory choice active when storage is unavailable.
        }
    }

    return (
        <fieldset className="color-switch">
            <legend>Colors</legend>
            {choices.map((choice) => (
                <label key={choice}>
                    <input
                        type="radio"
                        name="colors"
                        value={choice}
                        checked={color === choice}
                        onChange={() => choose(choice)}
                    />
                    {choice[0].toUpperCase() + choice.slice(1)}
                </label>
            ))}
        </fieldset>
    );
}
