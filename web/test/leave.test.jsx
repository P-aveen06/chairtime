import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import leaveModule from "../src/modules/leave/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);

function setup(list = []) {
    request.mockReset().mockResolvedValue(list);
    renderApp("/leave", { modules: [leaveModule] });
}

const entry = { id: 1, person: "Asha Rao", firstDay: "2027-02-01", lastDay: "2027-02-05", reason: "Time off", days: 5, status: "asked" };

function fillForm() {
    fireEvent.change(screen.getByLabelText("Person"), { target: { value: entry.person } });
    fireEvent.change(screen.getByLabelText("First day"), { target: { value: entry.firstDay } });
    fireEvent.change(screen.getByLabelText("Last day"), { target: { value: entry.lastDay } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: entry.reason } });
}

describe("Leave module", () => {
    it("registers the route and order-90 menu entry", () => {
        expect(leaveModule.menu).toEqual({ label: "Leave", to: "/leave", order: 90 });
        expect(leaveModule.routes.map((route) => route.path)).toEqual(["/leave"]);
    });

    it("opens Leave from the menu and shows fields and the empty state", async () => {
        request.mockReset().mockResolvedValue([]);
        renderApp("/", { modules: [leaveModule] });
        fireEvent.click(screen.getByRole("link", { name: "Leave" }));
        expect(await screen.findByText("No leave requests yet")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Leave" })).toBeInTheDocument();
        for (const label of ["Person", "First day", "Last day", "Reason"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Ask for leave" })).toBeInTheDocument();
        expect(screen.getByLabelText("Who is away on")).toBeInTheDocument();
    });

    it("creates and reloads a request in the table", async () => {
        setup();
        await screen.findByText("No leave requests yet");
        request.mockResolvedValueOnce(entry).mockResolvedValueOnce([entry]);
        fillForm();
        fireEvent.click(screen.getByRole("button", { name: "Ask for leave" }));
        expect(await screen.findByText(entry.person)).toBeInTheDocument();
        expect(screen.getByText("2027-02-01 to 2027-02-05")).toBeInTheDocument();
        expect(screen.getByText("5 days")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/leave", { person: entry.person, firstDay: entry.firstDay, lastDay: entry.lastDay, reason: entry.reason });
        expect(request).toHaveBeenCalledWith("GET", "/leave");
    });

    it("shows duplicate and rejected create errors while retaining form values", async () => {
        setup();
        await screen.findByText("No leave requests yet");
        request.mockResolvedValueOnce(entry).mockResolvedValueOnce([entry]).mockRejectedValueOnce(new Error("Already asked for these days"));
        fillForm();
        fireEvent.click(screen.getByRole("button", { name: "Ask for leave" }));
        await screen.findByText(entry.person);
        fireEvent.click(screen.getByRole("button", { name: "Ask for leave" }));
        expect(await screen.findByText("Already asked for these days")).toBeInTheDocument();
        expect(screen.getByLabelText("Person")).toHaveValue(entry.person);
        expect(screen.getByLabelText("First day")).toHaveValue(entry.firstDay);
        expect(screen.getByLabelText("Last day")).toHaveValue(entry.lastDay);
        expect(screen.getByLabelText("Reason")).toHaveValue(entry.reason);
        expect(request).toHaveBeenCalledWith("POST", "/leave", { person: entry.person, firstDay: entry.firstDay, lastDay: entry.lastDay, reason: entry.reason });
        expect(request).toHaveBeenCalledTimes(4);
    });

    it("shows a rejected initial load without an unhandled rejection", async () => {
        request.mockReset().mockRejectedValue(new Error("List failed"));
        renderApp("/leave", { modules: [leaveModule] });
        expect(await screen.findByText("List failed")).toBeInTheDocument();
    });

    it("answers pending requests once and shows rejected answer errors", async () => {
        setup([entry]);
        await screen.findByText(entry.person);
        expect(screen.getByRole("button", { name: "Approve Asha Rao 2027-02-01" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Decline Asha Rao 2027-02-01" })).toBeInTheDocument();
        request.mockResolvedValueOnce({ status: "approved" }).mockResolvedValueOnce([{ ...entry, status: "approved" }]);
        fireEvent.click(screen.getByRole("button", { name: "Approve Asha Rao 2027-02-01" }));
        expect(await screen.findByText("Approved")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Approve Asha Rao 2027-02-01" })).not.toBeInTheDocument();
        cleanup();
        setup([entry]);
        await screen.findByText(entry.person);
        request.mockRejectedValueOnce(new Error("Already answered"));
        fireEvent.click(screen.getByRole("button", { name: "Decline Asha Rao 2027-02-01" }));
        expect(await screen.findByText("Already answered")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Decline Asha Rao 2027-02-01" })).toBeInTheDocument();
        request.mockResolvedValueOnce({ status: "declined" }).mockResolvedValueOnce([{ ...entry, status: "declined" }]);
        fireEvent.click(screen.getByRole("button", { name: "Decline Asha Rao 2027-02-01" }));
        expect(await screen.findByText("Declined")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Approve Asha Rao 2027-02-01" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Decline Asha Rao 2027-02-01" })).not.toBeInTheDocument();
    });

    it("checks who is away for a date and shows everyone in for an empty result", async () => {
        setup();
        await screen.findByText("No leave requests yet");
        fireEvent.change(screen.getByLabelText("Who is away on"), { target: { value: "2031-04-12" } });
        request.mockResolvedValueOnce(["Jordan Vale"]);
        fireEvent.click(screen.getByRole("button", { name: "Check date" }));
        expect(await screen.findByText("Jordan Vale")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/leave/away?date=2031-04-12");
        fireEvent.change(screen.getByLabelText("Who is away on"), { target: { value: "2031-05-01" } });
        request.mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Check date" }));
        expect(await screen.findByText("Everyone is in")).toBeInTheDocument();
    });

    it("validates an empty date and shows rejected away lookup errors", async () => {
        setup();
        await screen.findByText("No leave requests yet");
        fireEvent.click(screen.getByRole("button", { name: "Check date" }));
        expect(await screen.findByText("date is required")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Who is away on"), { target: { value: "2031-04-12" } });
        request.mockRejectedValueOnce(new Error("Lookup failed"));
        fireEvent.click(screen.getByRole("button", { name: "Check date" }));
        expect(await screen.findByText("Lookup failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Who is away on")).toHaveValue("2031-04-12");
    });

    it("shows decline status for an answered request", async () => {
        setup([{ ...entry, status: "declined" }]);
        expect(await screen.findByText("Declined")).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByRole("button", { name: "Decline Asha Rao 2027-02-01" })).not.toBeInTheDocument());
    });
});
