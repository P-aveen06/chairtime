import { readFileSync } from "node:fs";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

describe("home page", () => {
    it("shows the introduction and ordered salon steps", () => {
        renderApp("/");

        expect(screen.getByRole("heading", { level: 2, name: "Open your salon in three steps" })).toBeInTheDocument();
        const steps = within(screen.getByRole("list")).getAllByText(/Write down what you offer|Add the people who work here|Take the first appointment/);
        expect(steps.map((step) => step.textContent)).toEqual([
            "Write down what you offer",
            "Add the people who work here",
            "Take the first appointment",
        ]);
    });

    it("renders the complete step copy with visible separators", () => {
        renderApp("/");

        expect(screen.getByRole("heading", { level: 2, name: "Open your salon in three steps" })).toBeInTheDocument();
        expect(document.querySelector(".steps").textContent.replace(/\\s+/g, " ").trim()).toBe(
            "1 Write down what you offer Each service has a price and a length in minutes. " +
            "2 Add the people who work here Say when each of them starts and stops. " +
            "3 Take the first appointment Pick a client, a person and a free time.",
        );
    });

    it("uses the specified salon theme and page frame declarations", async () => {
        const theme = readFileSync("src/theme.css", "utf8");
        const styles = readFileSync("src/styles.css", "utf8");
        for (const declaration of [
            "color-scheme: light dark", "--radius: 1.25rem", "--bg: light-dark(#f6ecee, #1a1216)",
            "--surface: light-dark(#ffffff, #261a20)", "--nav-current-bg: light-dark(#8a2a56, #f5a3c4)",
        ]) expect(theme).toContain(declaration);
        for (const declaration of [
            "font-family: Charter, \"Iowan Old Style\", \"Palatino Linotype\", Georgia, serif",
            "background: var(--nav-bg)", "border-radius: var(--radius)",
            "grid-template-columns: 15.5rem minmax(0, 1fr)", "@media (min-width: 60rem)",
        ]) expect(styles).toContain(declaration);
    });

    it("does not request data", () => {
        renderApp("/");
        expect(request).not.toHaveBeenCalled();
    });
});
