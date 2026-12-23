import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import clientsModule from "../src/modules/clients/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);
const meera = { id: 1, name: "Meera Iyer", phone: "555 0102", email: "meera@example.com" };
const kiran = { id: 2, name: "Kiran Das", phone: "555 0199", email: "" };
function setup(list = []) {
    request.mockReset().mockResolvedValue(list);
    renderApp("/clients", { modules: [clientsModule] });
}
function fill(name, phone, email = "") {
    fireEvent.change(screen.getByLabelText("Client name"), { target: { value: name } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: phone } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
}

describe("Clients module", () => {
    it("registers the Clients menu and route", () => {
        expect(clientsModule.menu).toEqual({ label: "Clients", to: "/clients", order: 30 });
        expect(clientsModule.routes.map((route) => route.path)).toEqual(["/clients"]);
    });
    it("shows empty and populated lists", async () => {
        setup();
        expect(await screen.findByText("No clients yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Client name")).toBeInTheDocument();
        expect(screen.getByLabelText("Phone")).toBeInTheDocument();
        expect(screen.getByLabelText("Email")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add client" })).toBeInTheDocument();
        setup([meera]);
        expect(await screen.findByText("Meera Iyer")).toBeInTheDocument();
        expect(screen.getByText("555 0102")).toBeInTheDocument();
        expect(screen.getByText("meera@example.com")).toBeInTheDocument();
    });
    it("creates a client and reloads the list", async () => {
        setup(); await screen.findByText("No clients yet");
        request.mockResolvedValueOnce(meera).mockResolvedValueOnce([meera]);
        fill(meera.name, meera.phone, meera.email);
        fireEvent.click(screen.getByRole("button", { name: "Add client" }));
        expect(await screen.findByText("Meera Iyer")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/clients", { name: meera.name, phone: meera.phone, email: meera.email });
    });
    it("filters live by name and phone and shows no matches", async () => {
        setup([meera, kiran]); await screen.findByText("Meera Iyer");
        request.mockResolvedValueOnce([meera]).mockResolvedValueOnce([kiran]).mockResolvedValueOnce([]);
        const search = screen.getByLabelText("Find a client");
        fireEvent.change(search, { target: { value: "Meera" } });
        expect(await screen.findByText("Meera Iyer")).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByText("Kiran Das")).not.toBeInTheDocument());
        fireEvent.change(search, { target: { value: "0199" } });
        expect(await screen.findByText("Kiran Das")).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByText("Meera Iyer")).not.toBeInTheDocument());
        fireEvent.change(search, { target: { value: "nobody" } });
        expect(await screen.findByText("No clients match")).toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("GET", "/clients?q=nobody");
    });
    it("shows rejected search requests", async () => {
        setup([meera]); await screen.findByText("Meera Iyer");
        request.mockRejectedValueOnce(new Error("Search failed"));
        fireEvent.change(screen.getByLabelText("Find a client"), { target: { value: "broken" } });
        expect(await screen.findByRole("alert")).toHaveTextContent("Search failed");
    });
    it("preserves form values after rejected create", async () => {
        setup(); await screen.findByText("No clients yet");
        request.mockRejectedValueOnce(new Error("Phone number already used"));
        fill("Kiran Das", "555 0102");
        fireEvent.click(screen.getByRole("button", { name: "Add client" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Phone number already used");
        expect(screen.getByLabelText("Client name")).toHaveValue("Kiran Das");
        expect(screen.getByLabelText("Phone")).toHaveValue("555 0102");
    });
    it("shows rejected initial list and reload requests", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("List failed"));
        renderApp("/clients", { modules: [clientsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("List failed");
        cleanup();
        setup(); await screen.findByText("No clients yet");
        request.mockResolvedValueOnce(meera).mockRejectedValueOnce(new Error("Reload failed"));
        fill(meera.name, meera.phone, meera.email);
        fireEvent.click(screen.getByRole("button", { name: "Add client" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Reload failed");
    });
});
