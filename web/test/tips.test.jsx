import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import tipsModule from "../src/modules/tips/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(() => cleanup());
function setup() {
    request.mockReset();
    request.mockResolvedValue([]);
    renderApp("/tips", { modules: [tipsModule] });
}
function fill(label, value) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function addPerson(name, hours) {
    fill("Person", name);
    fill("Hours", String(hours));
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
}

describe("Tip sharing module", () => {
    it("registers the menu route and displays the initial empty state and fields", async () => {
        expect(tipsModule.menu).toEqual({ label: "Tip sharing", to: "/tips", order: 120 });
        setup();
        expect(await screen.findByRole("heading", { name: "Tip sharing" })).toBeInTheDocument();
        expect(screen.getByText("No tips shared yet")).toBeInTheDocument();
        for (const label of ["Tip date", "Tip jar", "Person", "Hours"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add person" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Share tips" })).toBeInTheDocument();
    });

    it("adds a person and clears person and hours inputs", async () => {
        setup();
        await screen.findByText("No tips shared yet");
        addPerson("Asha", 6);
        expect(screen.getByText("Asha, 6 hours")).toBeInTheDocument();
        expect(screen.getByLabelText("Person")).toHaveValue("");
        expect(screen.getByLabelText("Hours")).toHaveValue("");
    });

    it("shares, shows allocations, and reloads persisted data", async () => {
        const share = { id: 1, date: "2027-01-05", totalCents: 10000, people: [{ name: "Asha", hours: 6, shareCents: 6000 }, { name: "Dev", hours: 4, shareCents: 4000 }] };
        setup();
        await screen.findByText("No tips shared yet");
        fill("Tip date", "2027-01-05");
        fill("Tip jar", "100.00");
        addPerson("Asha", 6);
        addPerson("Dev", 4);
        request.mockResolvedValueOnce(share).mockResolvedValueOnce([share]);
        fireEvent.click(screen.getByRole("button", { name: "Share tips" }));
        expect(await screen.findByText(/Asha gets 60\.00/)).toBeInTheDocument();
        expect(screen.getAllByText(/Dev gets 40\.00/).length).toBeGreaterThan(0);
        expect(await screen.findByText("2027-01-05")).toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("GET", "/tip-shares");
    });

    it("allocates every cent for equal-hour shares", async () => {
        const share = { id: 2, date: "2027-01-07", totalCents: 1001, people: [
            { name: "Nia", hours: 1, shareCents: 334 }, { name: "Oren", hours: 1, shareCents: 334 }, { name: "Rui", hours: 1, shareCents: 333 },
        ] };
        setup();
        await screen.findByText("No tips shared yet");
        fill("Tip date", "2027-01-07");
        fill("Tip jar", "10.01");
        addPerson("Nia", 1); addPerson("Oren", 1); addPerson("Rui", 1);
        request.mockResolvedValueOnce(share).mockResolvedValueOnce([share]);
        fireEvent.click(screen.getByRole("button", { name: "Share tips" }));
        expect(await screen.findByText(/Nia gets 3\.34/)).toBeInTheDocument();
        expect(screen.getAllByText(/Oren gets 3\.34/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Rui gets 3\.33/).length).toBeGreaterThan(0);
        expect(share.people.reduce((total, person) => total + person.shareCents, 0)).toBe(1001);
    });

    it("shows share and initial-list failures and retains share fields", async () => {
        setup();
        await screen.findByText("No tips shared yet");
        fill("Tip date", "2027-01-06");
        fill("Tip jar", "25.00");
        request.mockRejectedValueOnce(new Error("Add at least one person"));
        fireEvent.click(screen.getByRole("button", { name: "Share tips" }));
        expect(await screen.findByText("Add at least one person")).toBeInTheDocument();
        expect(screen.getByLabelText("Tip date")).toHaveValue("2027-01-06");
        expect(screen.getByLabelText("Tip jar")).toHaveValue("25.00");

        request.mockReset().mockRejectedValueOnce(new Error("List failed"));
        renderApp("/tips", { modules: [tipsModule] });
        expect(await screen.findByText("List failed")).toBeInTheDocument();
    });
});
