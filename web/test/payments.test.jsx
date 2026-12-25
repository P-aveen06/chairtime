import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import paymentsModule from "../src/modules/payments/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

const rows = [
    { id: 1, clientName: "Meera Iyer", start: "10:00" },
    { id: 2, clientName: "Jordan Lee", start: "11:00" },
];
function setup() {
    cleanup();
    request.mockReset();
    renderApp("/payments", { modules: [paymentsModule] });
}
async function loadDay(bookings = rows, paid = []) {
    request.mockResolvedValueOnce(bookings).mockResolvedValueOnce({ payments: paid });
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2027-01-04" } });
    fireEvent.click(screen.getByRole("button", { name: "Show day" }));
    await screen.findByText(bookings.length ? bookings[0].clientName : "Nothing to pay on this day");
}

describe("Payments module", () => {
    it("registers order 50 and renders its day form", () => {
        expect(paymentsModule.menu).toEqual({ label: "Payments", to: "/payments", order: 50 });
        setup();
        expect(screen.getByRole("heading", { name: "Payments" })).toBeInTheDocument();
        expect(screen.getByLabelText("Day")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show day" })).toBeInTheDocument();
    });

    it("shows bookings and the empty-day message", async () => {
        setup();
        await loadDay();
        expect(screen.getByText("10:00")).toBeInTheDocument();
        expect(screen.getByText("Jordan Lee")).toBeInTheDocument();
        setup();
        await loadDay([], []);
    });

    it("shows payment controls, defaults to card, and supports cash and card payments", async () => {
        setup();
        await loadDay([rows[0]]);
        expect(screen.getByLabelText("Tip")).toBeInTheDocument();
        expect(screen.getByLabelText("Card")).toBeChecked();
        const buttonName = "Take payment from Meera Iyer 10:00";
        expect(screen.getByRole("button", { name: buttonName })).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Tip"), { target: { value: "5.00" } });
        request.mockResolvedValueOnce({ bookingId: 1, totalCents: 3500 });
        fireEvent.click(screen.getByLabelText("Cash"));
        fireEvent.click(screen.getByRole("button", { name: buttonName }));
        expect(await screen.findByText("Paid 35.00")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/bookings/1/payment", { method: "cash", tipCents: 500 });
        expect(screen.getByLabelText("Tip")).toHaveValue("");
        expect(screen.queryByRole("button", { name: buttonName })).not.toBeInTheDocument();

        setup();
        await loadDay([rows[0]]);
        request.mockResolvedValueOnce({ bookingId: 1, totalCents: 3000 });
        fireEvent.click(screen.getByRole("button", { name: buttonName }));
        await screen.findByText("Paid 30.00");
        expect(request).toHaveBeenCalledWith("POST", "/bookings/1/payment", { method: "card", tipCents: 0 });
    });

    it("keeps tip and booking action after rejected payment; keeps day after rejected lookup", async () => {
        setup();
        await loadDay([rows[0]]);
        fireEvent.change(screen.getByLabelText("Tip"), { target: { value: "2.50" } });
        request.mockRejectedValueOnce(new Error("Payment failed"));
        fireEvent.click(screen.getByRole("button", { name: "Take payment from Meera Iyer 10:00" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Payment failed");
        expect(screen.getByLabelText("Tip")).toHaveValue("2.50");
        expect(screen.getByRole("button", { name: "Take payment from Meera Iyer 10:00" })).toBeInTheDocument();

        setup();
        fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2027-01-05" } });
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Lookup failed"));
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        expect(await screen.findByText("Lookup failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Day")).toHaveValue("2027-01-05");
    });
});
