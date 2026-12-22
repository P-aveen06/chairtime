import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import servicesModule from "../src/modules/services/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

const service = { id: 1, name: "Haircut", minutes: 45, priceCents: 3000, archived: false };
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
function loadDetail(overrides = {}) {
    request.mockReset().mockResolvedValueOnce({ ...service, ...overrides });
    renderApp(`/services/${service.id}`, { modules: [servicesModule] });
}

describe("Services module", () => {
    it("registers list and detail routes", () => {
        expect(servicesModule.menu).toEqual({ label: "Services", to: "/services", order: 10 });
        expect(servicesModule.routes.map((route) => route.path)).toEqual(["/services", "/services/:id"]);
    });
    it("shows empty and populated lists with detail links", async () => {
        setup();
        expect(await screen.findByText("No services yet")).toBeInTheDocument();
        setup([service]);
        expect(await screen.findByRole("link", { name: "Haircut" })).toHaveAttribute("href", "/services/1");
        expect(screen.getByText("45 min")).toBeInTheDocument();
        expect(screen.getByText("30.00")).toBeInTheDocument();
    });
    it("creates a service with cents conversion and reloads", async () => {
        setup(); await screen.findByText("No services yet");
        request.mockResolvedValueOnce(service).mockResolvedValueOnce([service]);
        fillService(); fireEvent.click(screen.getByRole("button", { name: "Add service" }));
        await screen.findByText("Haircut");
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/services", { name: "Haircut", minutes: 45, priceCents: 3000 });
    });
    it("shows rejected list and create requests while retaining create input", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("List failed"));
        renderApp("/services", { modules: [servicesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("List failed");
        cleanup();
        setup(); await screen.findByText("No services yet");
        request.mockRejectedValueOnce(new Error("Service already exists"));
        fillService(); fireEvent.click(screen.getByRole("button", { name: "Add service" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Service already exists");
        expect(screen.getByLabelText("Service name")).toHaveValue("Haircut");
    });
    it("shows rejected list reload after successful create", async () => {
        setup(); await screen.findByText("No services yet");
        request.mockResolvedValueOnce(service).mockRejectedValueOnce(new Error("Reload failed"));
        fillService(); fireEvent.click(screen.getByRole("button", { name: "Add service" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Reload failed");
    });
    it("loads initialized detail fields and saves edits", async () => {
        loadDetail();
        expect(await screen.findByRole("heading", { name: "Haircut" })).toBeInTheDocument();
        expect(screen.getByLabelText("Service name")).toHaveValue("Haircut");
        expect(screen.getByLabelText("Minutes")).toHaveValue(45);
        expect(screen.getByLabelText("Price")).toHaveValue("30.00");
        expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
        request.mockResolvedValueOnce({ ...service, minutes: 60 }).mockResolvedValueOnce({ ...service, minutes: 60 });
        fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "60" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "PATCH", "/services/1", { name: "Haircut", minutes: 60, priceCents: 3000 });
    });
    it("shows name validation and preserves edits after rejected save", async () => {
        loadDetail(); await screen.findByRole("heading", { name: "Haircut" });
        fireEvent.change(screen.getByLabelText("Service name"), { target: { value: "" } });
        request.mockRejectedValueOnce(new Error("name is required"));
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("name is required");
        expect(screen.getByLabelText("Service name")).toHaveValue("");
        expect(screen.getByLabelText("Minutes")).toHaveValue(45);
        expect(screen.getByLabelText("Price")).toHaveValue("30.00");
    });
    it("shows rejected detail loading", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("Detail failed"));
        renderApp("/services/1", { modules: [servicesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Detail failed");
    });
    it("archives and restores, showing failures for both actions", async () => {
        loadDetail(); await screen.findByRole("heading", { name: "Haircut" });
        request.mockResolvedValueOnce({ ...service, archived: true }).mockResolvedValueOnce({ ...service, archived: true });
        fireEvent.click(screen.getByRole("button", { name: "Archive service" }));
        expect(await screen.findByText("This service is archived")).toBeInTheDocument();
        request.mockRejectedValueOnce(new Error("Restore failed"));
        fireEvent.click(screen.getByRole("button", { name: "Restore service" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Restore failed");
    });
    it("handles archive failure", async () => {
        loadDetail(); await screen.findByRole("heading", { name: "Haircut" });
        request.mockRejectedValueOnce(new Error("Archive failed"));
        fireEvent.click(screen.getByRole("button", { name: "Archive service" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Archive failed");
    });
    it("archives then restores and reflects service in list", async () => {
        loadDetail(); await screen.findByRole("heading", { name: "Haircut" });
        request.mockResolvedValueOnce({ ...service, archived: true }).mockResolvedValueOnce({ ...service, archived: true });
        fireEvent.click(screen.getByRole("button", { name: "Archive service" }));
        expect(await screen.findByText("This service is archived")).toBeInTheDocument();
        request.mockResolvedValueOnce({ ...service, archived: false }).mockResolvedValueOnce({ ...service, archived: false });
        fireEvent.click(screen.getByRole("button", { name: "Restore service" }));
        await waitFor(() => expect(screen.queryByText("This service is archived")).not.toBeInTheDocument());
        request.mockResolvedValueOnce([service]);
        renderApp("/services", { modules: [servicesModule] });
        expect(await screen.findByRole("link", { name: "Haircut" })).toBeInTheDocument();
    });
});
