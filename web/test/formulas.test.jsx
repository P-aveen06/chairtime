import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import formulasModule from "../src/modules/formulas/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);

function setup(list = []) {
    request.mockReset().mockResolvedValue(list);
    renderApp("/formulas", { modules: [formulasModule] });
}

function fillPart(shade = "7.4", grams = "30") {
    fireEvent.change(screen.getByLabelText("Shade"), { target: { value: shade } });
    fireEvent.change(screen.getByLabelText("Grams"), { target: { value: grams } });
    fireEvent.click(screen.getByRole("button", { name: "Add part" }));
}

const warm = { id: 1, name: "Warm copper", parts: [{ shade: "7.4", grams: 30 }] };

describe("Colour formulas module", () => {
    it("registers the menu entry and route", () => {
        expect(formulasModule.menu).toEqual({ label: "Colour formulas", to: "/formulas", order: 110 });
        expect(formulasModule.routes.map((route) => route.path)).toEqual(["/formulas"]);
    });

    it("shows heading, empty state, fields, and actions", async () => {
        setup();
        expect(await screen.findByRole("heading", { name: "Colour formulas" })).toBeInTheDocument();
        expect(screen.getByText("No formulas yet")).toBeInTheDocument();
        for (const label of ["Formula name", "Shade", "Grams"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add part" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save formula" })).toBeInTheDocument();
    });

    it("adds and clears a part, saves it, and reloads the list", async () => {
        let saved = [];
        request.mockReset().mockImplementation((method, path, body) => {
            if (method === "GET") return Promise.resolve(saved);
            saved = [{ ...warm, name: body.name, parts: body.parts }];
            return Promise.resolve(saved[0]);
        });
        renderApp("/formulas", { modules: [formulasModule] });
        await screen.findByText("No formulas yet");
        fireEvent.change(screen.getByLabelText("Formula name"), { target: { value: "Warm copper" } });
        fillPart();
        expect(screen.getByText("30 g of 7.4")).toBeInTheDocument();
        expect(screen.getByLabelText("Shade")).toHaveValue("");
        expect(screen.getByLabelText("Grams")).toHaveValue(null);
        fireEvent.click(screen.getByRole("button", { name: "Save formula" }));
        expect(await screen.findByText("Warm copper")).toBeInTheDocument();
        expect(screen.getByText("30 g of 7.4")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/formulas", { name: "Warm copper", parts: [{ shade: "7.4", grams: 30 }] });
        expect(request.mock.calls.filter(([method]) => method === "GET")).toHaveLength(2);
    });

    it("shows API validation errors and retains the formula name when no parts exist", async () => {
        setup();
        await screen.findByText("No formulas yet");
        fireEvent.change(screen.getByLabelText("Formula name"), { target: { value: "Warm copper" } });
        request.mockRejectedValueOnce(new Error("Add at least one part"));
        fireEvent.click(screen.getByRole("button", { name: "Save formula" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one part");
        expect(screen.getByLabelText("Formula name")).toHaveValue("Warm copper");
    });

    it("retains all entered values after a rejected save", async () => {
        setup();
        await screen.findByText("No formulas yet");
        fireEvent.change(screen.getByLabelText("Formula name"), { target: { value: "Warm copper" } });
        fillPart();
        request.mockRejectedValueOnce(new Error("Formula already exists"));
        fireEvent.click(screen.getByRole("button", { name: "Save formula" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Formula already exists");
        expect(screen.getByLabelText("Formula name")).toHaveValue("Warm copper");
        expect(screen.getByText("30 g of 7.4")).toBeInTheDocument();
    });

    it("deletes a formula and reports a rejected delete", async () => {
        setup([warm, { id: 2, name: "Cool blue", parts: [{ shade: "8.3", grams: 15 }] }]);
        await screen.findByRole("button", { name: "Delete Warm copper" });
        request.mockResolvedValueOnce(undefined);
        fireEvent.click(screen.getByRole("button", { name: "Delete Warm copper" }));
        expect(request).toHaveBeenCalledWith("DELETE", "/formulas/1");
        request.mockRejectedValueOnce(new Error("Delete failed"));
        fireEvent.click(screen.getByRole("button", { name: "Delete Cool blue" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Delete failed");
    });

    it("shows a rejected list request", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("List failed"));
        renderApp("/formulas", { modules: [formulasModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("List failed");
    });
});
