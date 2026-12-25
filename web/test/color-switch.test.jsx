import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ColorSwitch from "../src/components/ColorSwitch.jsx";

afterEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.colors;
    vi.restoreAllMocks();
vi.unstubAllGlobals();
});

describe("ColorSwitch", () => {
    it("provides three named radio choices", () => {
        render(<ColorSwitch />);

        const fieldset = screen.getByRole("group", { name: "Colors" });
        expect(fieldset).toHaveClass("color-switch");
        expect(within(fieldset).getAllByRole("radio").map((radio) => radio.value)).toEqual(["light", "dark", "auto"]);
        expect(within(fieldset).getAllByRole("radio").every((radio) => radio.name === "colors")).toBe(true);
        expect(within(fieldset).getByLabelText("Auto")).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("auto");
    });

    it.each(["light", "dark", "auto"])("saves and applies %s", (choice) => {
        render(<ColorSwitch />);

        if (choice === "auto") fireEvent.click(screen.getByLabelText("Light"));
        fireEvent.click(screen.getByLabelText(choice[0].toUpperCase() + choice.slice(1)));

        expect(screen.getByLabelText(choice[0].toUpperCase() + choice.slice(1))).toBeChecked();
        expect(window.localStorage.getItem("chairtime.colors")).toBe(choice);
        expect(document.documentElement.dataset.colors).toBe(choice);
    });

    it("restores a saved choice after reopening", () => {
        window.localStorage.setItem("chairtime.colors", "dark");
        const first = render(<ColorSwitch />);
        first.unmount();
        render(<ColorSwitch />);

        expect(screen.getByLabelText("Dark")).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("dark");
    });

    it.each([null, "unknown"])("uses Auto when saved value is %s", (saved) => {
        if (saved !== null) window.localStorage.setItem("chairtime.colors", saved);
        render(<ColorSwitch />);

        expect(screen.getByLabelText("Auto")).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("auto");
    });

    it("uses Auto when storage cannot be read", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        render(<ColorSwitch />);

        expect(screen.getByLabelText("Auto")).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("auto");
    });

    it("keeps working when storage cannot be written", () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        render(<ColorSwitch />);

        fireEvent.click(screen.getByLabelText("Dark"));

        expect(screen.getByLabelText("Dark")).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("dark");
    });

    it("does not use matchMedia", () => {
        const matchMedia = vi.fn();
        vi.stubGlobal("matchMedia", matchMedia);
        render(<ColorSwitch />);

        expect(matchMedia).not.toHaveBeenCalled();
    });
});
