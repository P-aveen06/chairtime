import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import waitingListModule from "../src/modules/waiting-list/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);
const dev = { id: 1, name: "Dev Shah", phone: "555 0144", wants: "Haircut", askedOn: "2027-01-04", status: "waiting" };
function setup(list = []) {
    request.mockReset().mockResolvedValue(list);
    renderApp("/waiting-list", { modules: [waitingListModule] });
}
function fill(name, phone, wants, askedOn) {
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: name } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: phone } });
    fireEvent.change(screen.getByLabelText("Wants"), { target: { value: wants } });
    fireEvent.change(screen.getByLabelText("Asked on"), { target: { value: askedOn } });
}

describe("Waiting list module", () => {
    it("opens the empty waiting list from the menu", async () => {
        request.mockReset().mockResolvedValue([]);
        renderApp("/", { modules: [waitingListModule] });
        fireEvent.click(screen.getByRole("link", { name: "Waiting list" }));
        expect(await screen.findByRole("heading", { name: "Waiting list" })).toBeInTheDocument();
        expect(await screen.findByText("Nobody is waiting")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/waiting-list");
    });
    it("registers its route and menu", () => {
        expect(waitingListModule.menu).toEqual({ label: "Waiting list", to: "/waiting-list", order: 60 });
        expect(waitingListModule.routes.map((route) => route.path)).toEqual(["/waiting-list"]);
    });
    it("shows empty and populated states in longest-waiting-first order", async () => {
        setup();
        expect(await screen.findByText("Nobody is waiting")).toBeInTheDocument();
        setup([{ id: 2, name: "Taylor Newer", phone: "555 0134", wants: "Color", askedOn: "2027-01-04" }, { id: 3, name: "Robin Longwait", phone: "555 0133", wants: "Trim", askedOn: "2027-01-03" }]);
        const rows = await screen.findAllByRole("row");
        expect(rows[1]).toHaveTextContent("Robin Longwait 555 0133 Trim 2027-01-03");
        expect(rows[2]).toHaveTextContent("Taylor Newer 555 0134 Color 2027-01-04");
        expect(document.querySelector("tbody")).toHaveTextContent("Robin Longwait 555 0133 Trim 2027-01-03 Offer a place to Robin LongwaitTaylor Newer 555 0134 Color 2027-01-04 Offer a place to Taylor Newer");
    });
    it("creates an entry and reloads", async () => {
        setup(); await screen.findByText("Nobody is waiting");
        request.mockResolvedValueOnce(dev).mockResolvedValueOnce([dev]).mockResolvedValueOnce([]);
        fill(dev.name, dev.phone, dev.wants, dev.askedOn);
        fireEvent.click(screen.getByRole("button", { name: "Add to list" }));
        expect(await screen.findByText(dev.name)).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/waiting-list", { name: dev.name, phone: dev.phone, wants: dev.wants, askedOn: dev.askedOn });
        await waitFor(() => expect(request.mock.calls.filter(([method]) => method === "GET")).toHaveLength(4));
        fireEvent.click(screen.getByRole("button", { name: "Refresh list" }));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(7));
    });
    it("shows duplicate errors and retains entered values while allowing a distinct entry", async () => {
        setup(); await screen.findByText("Nobody is waiting");
        request.mockRejectedValueOnce(new Error("Already on the waiting list"));
        fill("Morgan Second", "555 0441", "Color", "2027-01-05");
        fireEvent.click(screen.getByRole("button", { name: "Add to list" }));
        expect(await screen.findByText("Already on the waiting list")).toBeInTheDocument();
        expect(screen.getByLabelText("Name")).toHaveValue("Morgan Second");
        expect(screen.getByLabelText("Phone")).toHaveValue("555 0441");
        expect(screen.getByLabelText("Wants")).toHaveValue("Color");
        expect(screen.getByLabelText("Asked on")).toHaveValue("2027-01-05");
        request.mockResolvedValueOnce(dev).mockResolvedValueOnce([dev]).mockResolvedValueOnce([]);
        fill("Dev Shah", "555 0144", "Haircut", "2027-01-04");
        fireEvent.click(screen.getByRole("button", { name: "Add to list" }));
        expect(await screen.findByText("Dev Shah")).toBeInTheDocument();
    });
    it("shows rejected initial loads and post-create reloads", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("List failed")).mockResolvedValue([]);
        renderApp("/waiting-list", { modules: [waitingListModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("List failed");
        cleanup(); setup(); await screen.findByText("Nobody is waiting");
        request.mockResolvedValueOnce(dev).mockRejectedValueOnce(new Error("Reload failed")).mockResolvedValue([]);
        fill(dev.name, dev.phone, dev.wants, dev.askedOn);
        fireEvent.click(screen.getByRole("button", { name: "Add to list" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Reload failed");
        expect(screen.getByLabelText("Name")).toHaveValue("");
        request.mockRejectedValueOnce(new Error("Refresh failed"));
        fireEvent.click(screen.getByRole("button", { name: "Refresh list" }));
        expect(await screen.findByText("Refresh failed")).toBeInTheDocument();
    });
});
