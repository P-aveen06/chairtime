import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import servicesModule from "../src/modules/services/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

const service = { id: 1, name: "Haircut", minutes: 45, priceCents: 3000 };

function setup(list = []) {
    request.mockReset();
    request.mockResolvedValueOnce(list);
    return renderApp("/services", { modules: [servicesModule] });
}

function fillService() {
    fireEvent.change(screen.getByLabelText("Service name"), { target: { value: "Haircut" } });
    fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "45" } });
    fireEvent.change(screen.getByLabelText("Price"), { target: { value: "30.00" } });
}

describe("Services module", () => {
    it("registers its menu entry and route", () => {
        expect(servicesModule.menu).toEqual({ label: "Services", to: "/services", order: 10 });
        expect(servicesModule.routes[0].path).toBe("/services");
    });

    it("shows an empty list", async () => {
        setup();
        expect(await screen.findByText("No services yet")).toBeInTheDocument();
    });

    it("renders populated services", async () => {
        setup([service]);
        expect(await screen.findByText("Haircut")).toBeInTheDocument();
        expect(screen.getByText("45 min")).toBeInTheDocument();
        expect(screen.getByText("30.00")).toBeInTheDocument();
    });

    it("creates a service with the price converted to cents and reloads the list", async () => {
        setup();
        await screen.findByText("No services yet");
        request.mockResolvedValueOnce(service).mockResolvedValueOnce([service]);
        fillService();
        fireEvent.click(screen.getByRole("button", { name: "Add service" }));
        await screen.findByText("Haircut");
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/services", { name: "Haircut", minutes: 45, priceCents: 3000 });
        expect(screen.getByText("30.00")).toBeInTheDocument();
    });

    it("shows rejected list requests", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("List failed"));
        renderApp("/services", { modules: [servicesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("List failed");
    });

    it("shows rejected creation and keeps entered values", async () => {
        setup();
        await screen.findByText("No services yet");
        request.mockRejectedValueOnce(new Error("Service already exists"));
        fillService();
        fireEvent.click(screen.getByRole("button", { name: "Add service" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Service already exists");
        expect(screen.getByLabelText("Service name")).toHaveValue("Haircut");
        expect(screen.getByLabelText("Minutes")).toHaveValue(45);
        expect(screen.getByLabelText("Price")).toHaveValue("30.00");
    });
});
