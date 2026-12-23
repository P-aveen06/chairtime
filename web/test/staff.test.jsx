import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import staffModule from "../src/modules/staff/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);
const asha = { id: 1, name: "Asha Rao", title: "Stylist", active: true };
function setup(list = []) {
    request.mockReset().mockResolvedValue(list);
    renderApp("/staff", { modules: [staffModule] });
}
function fill(name, title) {
    fireEvent.change(screen.getByLabelText("Staff name"), { target: { value: name } });
    fireEvent.change(screen.getByLabelText("Job title"), { target: { value: title } });
}
function loadDetail(member = asha) {
    request.mockReset().mockResolvedValue(member);
    renderApp(`/staff/${member.id}`, { modules: [staffModule] });
}

describe("Staff module", () => {
    it("registers the Staff menu and list/detail routes", () => {
        expect(staffModule.menu).toEqual({ label: "Staff", to: "/staff", order: 20 });
        expect(staffModule.routes.map((route) => route.path)).toEqual(["/staff", "/staff/:id"]);
    });
    it("shows the staff list with detail links and add form", async () => {
        setup([asha]);
        expect(await screen.findByRole("heading", { name: "Staff" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Asha Rao" })).toHaveAttribute("href", "/staff/1");
        expect(screen.getByText("Stylist")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add staff member" })).toBeInTheDocument();
    });
    it("creates a staff member and reloads the list", async () => {
        setup();
        await screen.findByText("No staff yet");
        request.mockResolvedValueOnce(asha).mockResolvedValueOnce([asha]);
        fill(asha.name, asha.title);
        fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
        expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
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
    it("loads initialized detail values and saves unchanged or changed fields", async () => {
        loadDetail();
        expect(await screen.findByRole("heading", { name: "Asha Rao" })).toBeInTheDocument();
        expect(screen.getByLabelText("Staff name")).toHaveValue("Asha Rao");
        expect(screen.getByLabelText("Job title")).toHaveValue("Stylist");
        request.mockResolvedValueOnce(asha).mockResolvedValueOnce(asha);
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "PATCH", "/staff/1", { name: "Asha Rao", title: "Stylist" });
        request.mockResolvedValueOnce({ ...asha, title: "Senior stylist" }).mockResolvedValueOnce({ ...asha, title: "Senior stylist" });
        fireEvent.change(screen.getByLabelText("Job title"), { target: { value: "Senior stylist" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("PATCH", "/staff/1", { name: "Asha Rao", title: "Senior stylist" }));
    });
    it("shows validation and retains typed values after a rejected save", async () => {
        loadDetail();
        await screen.findByRole("heading", { name: "Asha Rao" });
        fireEvent.change(screen.getByLabelText("Staff name"), { target: { value: "" } });
        request.mockRejectedValueOnce(new Error("name is required"));
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("name is required");
        expect(screen.getByLabelText("Staff name")).toHaveValue("");
        fireEvent.change(screen.getByLabelText("Staff name"), { target: { value: "Blair Chen" } });
        fireEvent.change(screen.getByLabelText("Job title"), { target: { value: "Colorist" } });
        request.mockRejectedValueOnce(new Error("Staff member already exists"));
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Staff member already exists");
        expect(screen.getByLabelText("Staff name")).toHaveValue("Blair Chen");
        expect(screen.getByLabelText("Job title")).toHaveValue("Colorist");
    });
    it("shows a rejected detail load", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("Detail failed"));
        renderApp("/staff/1", { modules: [staffModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Detail failed");
    });
    it("changes active status in both directions and handles status failures", async () => {
        loadDetail();
        await screen.findByRole("heading", { name: "Asha Rao" });
        request.mockResolvedValueOnce({ ...asha, active: false }).mockResolvedValueOnce({ ...asha, active: false });
        fireEvent.click(screen.getByRole("button", { name: "Mark as inactive" }));
        expect(await screen.findByText("No longer works here")).toBeInTheDocument();
        request.mockResolvedValueOnce({ ...asha, active: true }).mockResolvedValueOnce({ ...asha, active: true });
        fireEvent.click(screen.getByRole("button", { name: "Mark as active" }));
        await waitFor(() => expect(screen.queryByText("No longer works here")).not.toBeInTheDocument());
        request.mockRejectedValueOnce(new Error("Status failed"));
        fireEvent.click(screen.getByRole("button", { name: "Mark as inactive" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Status failed");
    });
    it("handles a rejected list reload after a successful create", async () => {
        setup();
        await screen.findByText("No staff yet");
        request.mockResolvedValueOnce(asha).mockRejectedValueOnce(new Error("Reload failed"));
        fill(asha.name, asha.title);
        fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Reload failed");
    });
});
