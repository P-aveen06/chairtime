import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DataTable from "../src/components/DataTable.jsx";

const columns = [{ header: "Name", render: (row) => row.name }];

describe("DataTable empty state", () => {
    it("renders the illustrated empty state and optional hint", () => {
        const { container } = render(
            <DataTable columns={columns} rows={[]} emptyText="No services yet" emptyHint="Add your first service." />,
        );

        const empty = container.querySelector(".empty");
        expect(empty?.tagName).toBe("DIV");
        const svg = empty.querySelector("svg");
        expect(svg).toHaveAttribute("viewBox", "0 0 48 48");
        expect(svg).toHaveAttribute("aria-hidden", "true");
        expect(svg.querySelectorAll("path")).toHaveLength(1);
        expect(svg.querySelector("path")).toHaveAttribute(
            "d",
            "M14 6v18h20V6zM10 20v8h28v-8M24 28v10M14 42c2-3 6-4 10-4s8 1 10 4",
        );
        expect(empty.querySelector("strong")).toHaveTextContent("No services yet");
        expect(empty.querySelectorAll("p")).toHaveLength(2);
        expect(empty.querySelectorAll("p")[1]).toHaveTextContent("Add your first service.");
    });

    it("omits the hint paragraph when no hint is supplied", () => {
        const { container } = render(<DataTable columns={columns} rows={[]} emptyText="No clients yet" />);

        const empty = container.querySelector(".empty");
        expect(empty.querySelector("strong")).toHaveTextContent("No clients yet");
        expect(empty.querySelectorAll("p")).toHaveLength(1);
    });
});
