import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import staffModule from "../src/modules/staff/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);
const asha = { id: 1, name: "Asha Rao", title: "Stylist" };
function setup(list = []) {
    request.mockReset().mockResolvedValue(list);
    renderApp("/staff", { modules: [staffModule] });
}
function fill(name, title) {
    fireEvent.change(screen.getByLabelText("Staff name"), { target: { value: name } });
    fireEvent.change(screen.getByLabelText("Job title"), { target: { value: title } });
}

describe("Staff module", () => {
    it("registers the Staff menu and route", () => {
        expect(staffModule.menu).toEqual({ label: "Staff", to: "/staff", order: 20 });
        expect(staffModule.routes.map((route) => route.path)).toEqual(["/staff"]);
    });
    it("shows empty and populated lists and the add form", async () => {
        setup();
        expect(await screen.findByRole("heading", { name: "Staff" })).toBeInTheDocument();
        expect(screen.getByText("No staff yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Staff name")).toBeInTheDocument();
        expect(screen.getByLabelText("Job title")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add staff member" })).toBeInTheDocument();
        setup([asha]);
        expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
        expect(screen.getByText("Stylist")).toBeInTheDocument();
    });
    it("creates a staff member and reloads the list", async () => {
        setup();
        await screen.findByText("No staff yet");
        request.mockResolvedValueOnce(asha).mockResolvedValueOnce([asha]);
        fill(asha.name, asha.title);
        fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
        expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
        expect(screen.getByText("Stylist")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/staff", { name: asha.name, title: asha.title });
        await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
        expect(request).toHaveBeenNthCalledWith(3, "GET", "/staff");
    });
    it("shows API errors and retains values after rejected creation", async () => {
        setup();
        await screen.findByText("No staff yet");
        request.mockRejectedValueOnce(new Error("Staff member already exists"));
        fill(asha.name, asha.title);
        fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Staff member already exists");
        expect(screen.getByLabelText("Staff name")).toHaveValue(asha.name);
        expect(screen.getByLabelText("Job title")).toHaveValue(asha.title);
    });
    it("shows a rejected list request", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("Staff load failed"));
        renderApp("/staff", { modules: [staffModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Staff load failed");
    });
});
