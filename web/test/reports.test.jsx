import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import reportsModule from "../src/modules/reports/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

function setup() {
    cleanup();
    request.mockReset();
    renderApp("/reports", { modules: [reportsModule] });
}
function submit(from = "2027-01-04", to = "2027-01-04") {
    fireEvent.change(screen.getByLabelText("From"), { target: { value: from } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: to } });
    fireEvent.click(screen.getByRole("button", { name: "Show report" }));
}

describe("Reports module", () => {
    it("registers the menu and renders the date form", () => {
        expect(reportsModule.menu).toEqual({ label: "Reports", to: "/reports", order: 130 });
        setup();
        expect(screen.getByRole("heading", { name: "Reports" })).toBeInTheDocument();
        expect(screen.getByLabelText("From")).toBeInTheDocument();
        expect(screen.getByLabelText("To")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show report" })).toBeInTheDocument();
    });

    it("validates missing dates and retains entered dates", async () => {
        setup();
        fireEvent.click(screen.getByRole("button", { name: "Show report" }));
        expect(await screen.findByText("from is required")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("From"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Show report" }));
        expect(await screen.findByText("to is required")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("To"), { target: { value: "2027-01-05" } });
        request.mockRejectedValueOnce(new Error("Staff report failed"));
        fireEvent.click(screen.getByRole("button", { name: "Show report" }));
        expect(await screen.findByText("Staff report failed")).toBeInTheDocument();
        expect(screen.getByLabelText("From")).toHaveValue("2027-01-04");
        expect(screen.getByLabelText("To")).toHaveValue("2027-01-05");
    });

    it("shows staff minutes, service income, and one chart bar per person", async () => {
        setup();
        request.mockResolvedValueOnce([
            { staffId: 1, name: "Alex Worker", bookedMinutes: 45 },
            { staffId: 2, name: "Sam Worker", bookedMinutes: 30 },
        ]).mockResolvedValueOnce([
            { serviceId: 1, name: "Consultation", priceCents: 6000 },
            { serviceId: 2, name: "Follow-up", priceCents: 1250 },
        ]);
        submit();
        expect((await screen.findAllByText("Alex Worker")).length).toBeGreaterThan(0);
        expect(screen.getByText("45 minutes")).toBeInTheDocument();
        expect(screen.getByText("30 minutes")).toBeInTheDocument();
        expect(screen.getByText("Consultation")).toBeInTheDocument();
        expect(screen.getByText("60.00")).toBeInTheDocument();
        expect(screen.getByText("Follow-up")).toBeInTheDocument();
        expect(screen.getByText("12.50")).toBeInTheDocument();
        const chart = screen.getByRole("list", { name: "Time by person" });
        expect(within(chart).getAllByRole("listitem")).toHaveLength(2);
    });

    it("shows the empty-range message", async () => {
        setup();
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
        submit();
        expect(await screen.findByText("No bookings in these dates")).toBeInTheDocument();
        expect(screen.queryByText("Time by person")).not.toBeInTheDocument();
    });

    it("shows errors from either report request without clearing dates", async () => {
        for (const failedRequest of [0, 1]) {
            setup();
            const results = [Promise.resolve([]), Promise.resolve([])];
            results[failedRequest] = Promise.reject(new Error(`Report ${failedRequest} failed`));
            request.mockReturnValueOnce(results[0]).mockReturnValueOnce(results[1]);
            submit("2027-01-04", "2027-01-06");
            expect(await screen.findByText(`Report ${failedRequest} failed`)).toBeInTheDocument();
            expect(screen.getByLabelText("From")).toHaveValue("2027-01-04");
            expect(screen.getByLabelText("To")).toHaveValue("2027-01-06");
        }
    });
});
