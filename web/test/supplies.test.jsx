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
        expect(suppliesModule.routes.map((route) => route.path)).toEqual(["/supplies"]);
    });

    it("shows the empty page and supply form", async () => {
        setup();
        expect(await screen.findByRole("heading", { name: "Supplies" })).toBeInTheDocument();
        expect(screen.getByText("No supplies yet")).toBeInTheDocument();
        for (const label of ["Supply name", "Unit", "Amount", "Lowest"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
    });

    it("displays populated supply rows", async () => {
        setup([shampoo]);
        expect(await screen.findByText("Shampoo")).toBeInTheDocument();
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
});
