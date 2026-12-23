import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DataTable from "../src/components/DataTable.jsx";

const columns = [{ header: "Name", render: (row) => row.name }];

describe("DataTable row count", () => {
    it("does not show a count for one row", () => {
        render(<DataTable columns={columns} rows={[{ id: 1, name: "One" }]} emptyText="Empty" />);

        expect(screen.queryByText(/in this list/)).not.toBeInTheDocument();
    });

    it("shows the count after the table wrapper for two rows", () => {
        const { container } = render(
            <DataTable columns={columns} rows={[{ id: 1, name: "One" }, { id: 2, name: "Two" }]} emptyText="Empty" />,
        );

        const wrapper = container.querySelector(".table-wrap");
        const count = screen.getByText("2 in this list");
        expect(count).toHaveClass("table-count");
        expect(wrapper.nextElementSibling).toBe(count);
    });
});

describe("shared stylesheet rules", () => {
    const css = readFileSync("src/styles.css", "utf8");

    it("contains empty-state presentation rules", () => {
        for (const rule of [
            ".empty {\n    margin: 1rem 0;\n    padding: 2rem 1rem;\n    border: 1px dashed var(--control-border);\n    border-radius: var(--radius);\n    background: var(--surface);\n    color: var(--muted);\n    text-align: center;",
            ".empty p {\n    margin: 0.5rem 0 0;",
            ".empty strong {\n    color: var(--text);\n    font-size: 1.0625rem;",
            ".empty svg {\n    width: 3rem;\n    height: 3rem;\n    fill: none;\n    stroke: var(--accent);\n    stroke-width: 1.75;\n    stroke-linecap: round;\n    stroke-linejoin: round;",
        ]) expect(css).toContain(rule);
    });

    it("contains form and choice layout rules", () => {
        for (const rule of [
            "grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));", "align-items: start;", "max-width: 28rem;",
            "min-height: 2.75rem;", "border-radius: 0.875rem;", ".choice-field {", "gap: 0.5rem;", "padding: 0;",
            ".choice {", "padding: 0.4rem 0.875rem;", ".choice:has(input:checked)",
            ".form > :not(.field, .button)", ".form > .button {", ".form > div:not([class])",
        ]) expect(css).toContain(rule);
    });

    it("contains alert, button, and danger-row button rules", () => {
        for (const rule of [
            '[role="alert"] {', "border: 1px solid var(--danger);", ".button:hover {", "filter: brightness(0.94);",
            ".table-wrap td .button {", ".table-wrap td .button.danger {", "background: transparent;",
        ]) expect(css).toContain(rule);
    });

    it("contains table and count presentation rules before the narrow media rule", () => {
        const narrow = css.indexOf("@media (max-width: 30rem)");
        for (const rule of [
            ".table-wrap {", "margin: 1rem 0 0.5rem;", "min-width: 36rem;", "th, td {", "vertical-align: middle;",
            "white-space: nowrap;", "td {\n    font-variant-numeric: tabular-nums;", ".table-wrap td > a {",
            ".table-wrap td > a:hover {", "tbody tr:hover {", "tbody tr:last-child td {", ".table-count {",
            "margin: 0 0 1rem;", "font-size: 0.8125rem;",
        ]) {
            expect(css).toContain(rule);
            expect(css.indexOf(rule)).toBeLessThan(narrow);
        }
    });
});
