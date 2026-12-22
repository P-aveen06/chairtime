import { deferred } from "./support.jsx";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ActionButton from "../src/components/ActionButton.jsx";
import BarChart from "../src/components/BarChart.jsx";
import DataTable from "../src/components/DataTable.jsx";
import Notice from "../src/components/Notice.jsx";

describe("DataTable", () => {
    const columns = [
        { header: "Name", render: (row) => row.name },
        { header: "Price", render: (row) => row.price },
    ];

    it("shows a header row and one row per item", () => {
        render(
            <DataTable
                columns={columns}
                rows={[
                    { id: 1, name: "Blue mug", price: "12.50" },
                    { id: 2, name: "Desk lamp", price: "30.00" },
                ]}
                emptyText="No products yet"
            />,
        );

        const table = screen.getByRole("table");
        expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Name", "Price"]);
        expect(within(table).getAllByRole("row")).toHaveLength(3);
        expect(screen.getByRole("cell", { name: "Desk lamp" })).toBeInTheDocument();
    });

    it("shows the empty text instead of a table when there are no rows", () => {
        render(<DataTable columns={columns} rows={[]} emptyText="No products yet" />);

        expect(screen.getByText("No products yet")).toBeInTheDocument();
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("keys rows without an id by their position", () => {
        render(<DataTable columns={columns} rows={[{ name: "A", price: "1" }, { name: "B", price: "2" }]} emptyText="None" />);

        expect(screen.getAllByRole("row")).toHaveLength(3);
    });
});

function renderArchive(props) {
    return render(<ActionButton {...props}>Archive Blue mug</ActionButton>);
}

describe("ActionButton", () => {
    it("runs its action when clicked", async () => {
        const onClick = vi.fn(async () => {});
        renderArchive({ onClick, onError: () => {} });

        fireEvent.click(screen.getByRole("button", { name: "Archive Blue mug" }));

        expect(onClick).toHaveBeenCalledTimes(1);
        await act(async () => {});
        expect(screen.getByRole("button", { name: "Archive Blue mug" })).toBeEnabled();
    });

    it("is disabled while its action is running", async () => {
        const reply = deferred();
        renderArchive({ onClick: () => reply.promise, onError: () => {} });

        fireEvent.click(screen.getByRole("button", { name: "Archive Blue mug" }));
        expect(screen.getByRole("button", { name: "Archive Blue mug" })).toBeDisabled();

        await act(async () => reply.resolve());
        expect(screen.getByRole("button", { name: "Archive Blue mug" })).toBeEnabled();
    });

    it("hands a failure to onError", async () => {
        const onError = vi.fn();
        renderArchive({
            variant: "danger",
            onClick: async () => {
                throw new Error("Could not archive");
            },
            onError,
        });

        fireEvent.click(screen.getByRole("button", { name: "Archive Blue mug" }));

        await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
        expect(onError.mock.calls[0][0].message).toBe("Could not archive");
        expect(screen.getByRole("button", { name: "Archive Blue mug" })).toHaveClass("danger");
    });
});

describe("BarChart", () => {
    const stock = [
        { label: "Blue mug", value: 10 },
        { label: "Desk lamp", value: 5 },
    ];

    it("lists each label with its value so screen readers can read it", () => {
        render(
            <BarChart
                label="Stock on hand"
                items={stock}
            />,
        );

        const list = screen.getByRole("list", { name: "Stock on hand" });
        expect(within(list).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Blue mug10", "Desk lamp5"]);
    });

    it("draws each bar in proportion to the largest value", () => {
        render(
            <BarChart
                label="Stock"
                items={stock}
            />,
        );

        const fills = [...document.querySelectorAll(".bar-fill")];
        expect(fills.map((fill) => fill.style.width)).toEqual(["100%", "50%"]);
    });

    it("draws empty bars when every value is zero, and nothing when there are no items", () => {
        const { unmount } = render(<BarChart label="Stock" items={[{ label: "Blue mug", value: 0 }]} />);
        expect(document.querySelector(".bar-fill").style.width).toBe("0%");
        unmount();

        render(<BarChart label="Stock" items={[]} />);
        expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    });
});

describe("Notice", () => {
    it("announces its message as an alert", () => {
        render(<Notice>Could not save the note</Notice>);

        expect(screen.getByRole("alert")).toHaveTextContent("Could not save the note");
    });

    it("renders nothing without a message", () => {
        const { container } = render(<Notice>{null}</Notice>);

        expect(container).toBeEmptyDOMElement();
    });
});
