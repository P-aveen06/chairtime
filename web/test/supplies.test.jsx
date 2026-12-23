import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import suppliesModule from "../src/modules/supplies/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);

function setup(list = []) {
    request.mockReset().mockResolvedValue(list);
    renderApp("/supplies", { modules: [suppliesModule] });
}

function fill(name, unit, amount, lowest) {
    fireEvent.change(screen.getByLabelText("Supply name"), { target: { value: name } });
    fireEvent.change(screen.getByLabelText("Unit"), { target: { value: unit } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: String(amount) } });
    fireEvent.change(screen.getByLabelText("Lowest"), { target: { value: String(lowest) } });
}

const shampoo = { id: 1, name: "Shampoo", unit: "bottle", amount: 6, lowest: 2 };

describe("Supplies module", () => {
    it("registers the menu entry and route", () => {
        expect(suppliesModule.menu).toEqual({ label: "Supplies", to: "/supplies", order: 80 });
        expect(suppliesModule.routes.map((route) => route.path)).toEqual(["/supplies", "/supplies/:id"]);
    });

    it("shows the empty page and supply form", async () => {
        setup();
        expect(await screen.findByRole("heading", { name: "Supplies" })).toBeInTheDocument();
        expect(screen.getByText("No supplies yet")).toBeInTheDocument();
        for (const label of ["Supply name", "Unit", "Amount", "Lowest"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
    });

    it("displays populated supply rows", async () => {
        setup([shampoo]);
        expect(await screen.findByRole("link", { name: "Shampoo" })).toHaveAttribute("href", "/supplies/1");
        expect(screen.getByText("6 bottle")).toBeInTheDocument();
    });

    it("creates a supply with numeric amounts and reloads the list", async () => {
        setup();
        await screen.findByText("No supplies yet");
        request.mockResolvedValueOnce(shampoo).mockResolvedValueOnce([shampoo]);
        fill("Shampoo", "bottle", 6, 2);
        fireEvent.click(screen.getByRole("button", { name: "Add supply" }));
        expect(await screen.findByText("Shampoo")).toBeInTheDocument();
        expect(screen.getByText("6 bottle")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/supplies", { name: "Shampoo", unit: "bottle", amount: 6, lowest: 2 });
        expect(request).toHaveBeenNthCalledWith(3, "GET", "/supplies");
    });

    it.each([[1, true], [2, true], [3, false]])("shows low-stock notice for amount %s", async (amount, shouldWarn) => {
        setup([{ ...shampoo, amount }]);
        await screen.findByText(`${amount} bottle`);
        expect(screen.queryByText("Order soon") !== null).toBe(shouldWarn);
    });

    it("shows rejected create errors and retains all entered values", async () => {
        setup();
        await screen.findByText("No supplies yet");
        request.mockRejectedValueOnce(new Error("Supply already exists"));
        fill("Shampoo", "tube", 3, 1);
        fireEvent.click(screen.getByRole("button", { name: "Add supply" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Supply already exists");
        expect(screen.getByLabelText("Supply name")).toHaveValue("Shampoo");
        expect(screen.getByLabelText("Unit")).toHaveValue("tube");
        expect(screen.getByLabelText("Amount")).toHaveValue(3);
        expect(screen.getByLabelText("Lowest")).toHaveValue(1);
    });

    it("shows rejected initial list and reload requests", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("List failed"));
        renderApp("/supplies", { modules: [suppliesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("List failed");
        cleanup();
        setup();
        await screen.findByText("No supplies yet");
        request.mockResolvedValueOnce(shampoo).mockRejectedValueOnce(new Error("Reload failed"));
        fill("Shampoo", "bottle", 6, 2);
        fireEvent.click(screen.getByRole("button", { name: "Add supply" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Reload failed");
    });

    it("shows an empty supply detail with change fields and actions", async () => {
        request.mockReset().mockImplementation((method, path) => path === "/supplies" ? Promise.resolve([shampoo]) : Promise.resolve([]));
        renderApp("/supplies/1", { modules: [suppliesModule] });
        expect(await screen.findByRole("heading", { name: "Shampoo" })).toBeInTheDocument();
        expect(screen.getByText("6 bottle left")).toBeInTheDocument();
        expect(screen.getByLabelText("How many")).toBeInTheDocument();
        expect(screen.getByLabelText("Date")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Take out" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Refill" })).toBeInTheDocument();
        expect(await screen.findByText("No changes yet")).toBeInTheDocument();
    });

    it("records take out and refill changes and refreshes detail data", async () => {
        let amount = 6;
        let changes = [];
        request.mockReset().mockImplementation((method, path, body) => {
            if (path === "/supplies") return Promise.resolve([{ ...shampoo, amount }]);
            if (path === "/supplies/1/changes" && method === "GET") return Promise.resolve(changes);
            if (path === "/supplies/1/changes") {
                amount += body.change;
                changes = [{ id: changes.length + 1, change: body.change, date: body.date, amount }, ...changes];
                return Promise.resolve(changes[0]);
            }
            return Promise.resolve([]);
        });
        renderApp("/supplies/1", { modules: [suppliesModule] });
        await screen.findByText("6 bottle left");
        fireEvent.change(screen.getByLabelText("How many"), { target: { value: "2" } });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Take out" }));
        expect(await screen.findByText("4 bottle left")).toBeInTheDocument();
        expect(await screen.findByText("-2")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Refill" }));
        expect(await screen.findByText("6 bottle left")).toBeInTheDocument();
        expect(await screen.findByText("+2")).toBeInTheDocument();
    });

    it("handles rejected detail, history, and action requests while retaining action fields", async () => {
        request.mockReset().mockImplementation((method, path) => {
            if (path === "/supplies") return Promise.reject(new Error("Supply load failed"));
            if (path.endsWith("/changes") && method === "GET") return Promise.reject(new Error("History load failed"));
            return Promise.reject(new Error("Not that many left"));
        });
        renderApp("/supplies/1", { modules: [suppliesModule] });
        expect(await screen.findByText("Supply load failed")).toBeInTheDocument();
        expect(await screen.findByText("History load failed")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("How many"), { target: { value: "10" } });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Take out" }));
        expect(await screen.findByText("Not that many left")).toBeInTheDocument();
        expect(screen.getByLabelText("How many")).toHaveValue(10);
        expect(screen.getByLabelText("Date")).toHaveValue("2027-01-04");
        expect(screen.getAllByRole("alert").some((alert) => alert.textContent === "Not that many left")).toBe(true);
    });
});
