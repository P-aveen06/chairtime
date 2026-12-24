import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import bookingsModule from "../src/modules/bookings/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

const client = { id: 11, name: "Nina Test", phone: "555-1010" };
const member = { id: 22, name: "Talia Test", title: "Colorist", active: true };
const service = { id: 33, name: "Contour Test", minutes: 45, priceCents: 2800, archived: false };
const booking = { id: 44, clientId: 11, staffId: 22, serviceId: 33, date: "2027-01-04", start: "10:00", end: "10:45", clientName: client.name, staffName: member.name, serviceName: service.name, status: "booked" };
function setup() {
    request.mockReset();
    request.mockResolvedValueOnce([client]).mockResolvedValueOnce([member]).mockResolvedValueOnce([service]);
    renderApp("/bookings", { modules: [bookingsModule] });
}
async function fillAndSubmit({ start = "10:00", clientName = client.name, staffName = member.name, serviceName = service.name } = {}) {
    await screen.findByLabelText("Client");
    fireEvent.change(screen.getByLabelText("Client"), { target: { value: clientName } });
    fireEvent.change(screen.getByLabelText("Staff member"), { target: { value: staffName } });
    fireEvent.change(screen.getByLabelText("Service"), { target: { value: serviceName } });
    fireEvent.change(screen.getByLabelText("Booking date"), { target: { value: "2027-01-04" } });
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: start } });
    fireEvent.click(screen.getByRole("button", { name: "Book" }));
}

describe("Bookings module", () => {
    it("registers order 5 and uses shared form, table, fields and action button", async () => {
        expect(bookingsModule.menu).toEqual({ label: "Bookings", to: "/bookings", order: 5 });
        setup();
        expect(await screen.findByRole("heading", { name: "Bookings" })).toBeInTheDocument();
        for (const name of ["Client", "Staff member", "Service", "Booking date", "Start time"]) expect(screen.getByLabelText(name)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Book" })).toBeInTheDocument();
        expect(screen.getByLabelText("Client")).toHaveAttribute("list");
        expect(screen.getByLabelText("Staff member")).toHaveAttribute("list");
        expect(screen.getByLabelText("Service")).toHaveAttribute("list");
        expect(screen.getByText("No bookings yet")).toBeInTheDocument();
    });
    it("submits matching record IDs, displays returned times and refreshes bookings", async () => {
        setup();
        request.mockResolvedValueOnce(booking).mockResolvedValueOnce([booking]);
        await fillAndSubmit();
        expect(await screen.findByText("Booked 10:00 to 10:45")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/bookings", { clientId: 11, staffId: 22, serviceId: 33, date: "2027-01-04", start: "10:00" });
        expect(await screen.findByText(client.name)).toBeInTheDocument();
        expect(screen.getByText("10:00 to 10:45")).toBeInTheDocument();
    });
    it("retains values after success, shows an overlapping conflict, then permits a non-overlapping booking", async () => {
        setup();
        request.mockResolvedValueOnce(booking).mockResolvedValueOnce([booking]);
        await fillAndSubmit();
        expect(await screen.findByText("Booked 10:00 to 10:45")).toBeInTheDocument();
        expect(screen.getByLabelText("Client")).toHaveValue(client.name);
        expect(screen.getByLabelText("Staff member")).toHaveValue(member.name);
        expect(screen.getByLabelText("Service")).toHaveValue(service.name);
        expect(screen.getByLabelText("Booking date")).toHaveValue("2027-01-04");

        request.mockRejectedValueOnce(new Error("This time is already booked"));
        fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "10:30" } });
        fireEvent.click(screen.getByRole("button", { name: "Book" }));
        expect(await screen.findByText("This time is already booked")).toBeInTheDocument();
        expect(screen.getByLabelText("Start time")).toHaveValue("10:30");
        expect(screen.getByLabelText("Client")).toHaveValue(client.name);

        request.mockResolvedValueOnce({ ...booking, start: "11:00", end: "11:45" }).mockResolvedValueOnce([]);
        fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "11:00" } });
        fireEvent.click(screen.getByRole("button", { name: "Book" }));
        expect(await screen.findByText("Booked 11:00 to 11:45")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/bookings", { clientId: 11, staffId: 22, serviceId: 33, date: "2027-01-04", start: "10:30" });
        expect(request).toHaveBeenCalledWith("POST", "/bookings", { clientId: 11, staffId: 22, serviceId: 33, date: "2027-01-04", start: "11:00" });
    });
    it.each([["clientName", "No Such Client", "No client with that name"], ["staffName", "No Such Staff", "No staff member with that name"], ["serviceName", "No Such Service", "No service with that name"]])("rejects unmatched %s", async (key, value, message) => {
        setup();
        await fillAndSubmit({ [key]: value });
        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(request).not.toHaveBeenCalledWith("POST", "/bookings", expect.anything());
    });
    it("shows rejected loading and booking requests without losing form values", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("Clients unavailable")).mockResolvedValueOnce([member]).mockResolvedValueOnce([service]).mockResolvedValueOnce([]);
        renderApp("/bookings", { modules: [bookingsModule] });
        expect(await screen.findByText("Clients unavailable")).toBeInTheDocument();
        document.body.innerHTML = "";
        setup();
        request.mockRejectedValueOnce(new Error("Booking failed"));
        await fillAndSubmit();
        expect(await screen.findByText("Booking failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Client")).toHaveValue(client.name);
        expect(screen.getByLabelText("Booking date")).toHaveValue("2027-01-04");
    });
    it("links to day view and validates an empty date", async () => {
        setup();
        expect(await screen.findByRole("link", { name: "See a day" })).toHaveAttribute("href", "/bookings/day");
        renderApp("/bookings/day", { modules: [bookingsModule] });
        expect(screen.getByRole("heading", { name: "Day view" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        expect(await screen.findByText("date is required")).toBeInTheDocument();
    });
    it("shows empty days and retains the entered date after a rejected load", async () => {
        request.mockReset();
        renderApp("/bookings/day", { modules: [bookingsModule] });
        fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2027-01-05" } });
        request.mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        expect(await screen.findByText("No bookings on this day")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2027-01-06" } });
        request.mockRejectedValueOnce(new Error("Day unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        expect(await screen.findByText("Day unavailable")).toBeInTheDocument();
        expect(screen.getByLabelText("Day")).toHaveValue("2027-01-06");
    });
    it("orders bookings and cancels only the selected booking, reporting cancellation errors", async () => {
        request.mockReset();
        renderApp("/bookings/day", { modules: [bookingsModule] });
        const late = { ...booking, id: 45, clientName: "Asha Rao", start: "11:00", end: "11:45" };
        const early = { ...booking, id: 46, clientName: "Meera Iyer", start: "10:00" };
        request.mockResolvedValueOnce([late, early]);
        fireEvent.change(screen.getByLabelText("Day"), { target: { value: booking.date } });
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        const earlyButton = await screen.findByRole("button", { name: "Cancel Meera Iyer 10:00" });
        expect(screen.getByRole("button", { name: "Cancel Asha Rao 11:00" })).toBeInTheDocument();
        const rows = screen.getAllByRole("row");
        expect(rows[1]).toHaveTextContent("Meera Iyer");
        expect(rows[2]).toHaveTextContent("Asha Rao");
        request.mockRejectedValueOnce(new Error("Cancel failed"));
        fireEvent.click(earlyButton);
        expect(await screen.findByText("Cancel failed")).toBeInTheDocument();
        request.mockResolvedValueOnce({});
        fireEvent.click(earlyButton);
        expect(await screen.findByText("Cancelled")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Cancel Meera Iyer 10:00" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Cancel Asha Rao 11:00" })).toBeInTheDocument();
    });
    it("renders unpaid and paid appointment details and payment navigation", async () => {
        request.mockReset().mockResolvedValueOnce({ ...booking, clientPhone: client.phone, priceCents: 1500, paid: false });
        const unpaidPage = renderApp("/bookings/44", { modules: [bookingsModule] });
        expect(await screen.findByRole("heading", { name: client.name })).toBeInTheDocument();
        const lead = screen.getByText("Contour Test with Talia Test").closest("p");
        expect(lead).toHaveClass("lead");
        expect(screen.getByText("Booked")).toHaveClass("badge");
        const facts = screen.getByText("Day").closest("dl");
        expect(facts).toHaveClass("facts", "card");
        expect(facts.querySelectorAll("div")).toHaveLength(4);
        for (const fact of facts.querySelectorAll("div")) {
            expect(fact.querySelector("dt")).toBeInTheDocument();
            expect(fact.querySelector("dd")).toBeInTheDocument();
        }
        expect(screen.getByText("Monday 4 January")).toBeInTheDocument();
        expect(screen.getByText("10:00 to 10:45")).toBeInTheDocument();
        expect(screen.getByText(client.phone)).toBeInTheDocument();
        expect(screen.getByText("15.00, not paid yet")).toBeInTheDocument();
        const linkRow = screen.getByRole("link", { name: "Open client" }).closest("p");
        expect(linkRow).toHaveClass("link-row");
        expect(screen.getByRole("link", { name: "Open client" })).toHaveAttribute("href", "/clients/11");
        expect(screen.getByRole("link", { name: "Take the payment" })).toHaveAttribute("href", "/payments");
        expect(screen.getByRole("link", { name: "All bookings" })).toHaveAttribute("href", "/bookings");

        unpaidPage.unmount();
        request.mockReset().mockResolvedValueOnce({ ...booking, priceCents: 1500, paid: true });
        renderApp("/bookings/44", { modules: [bookingsModule] });
        expect(await screen.findByText("15.00, paid")).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Take the payment" })).not.toBeInTheDocument();
    });
    it("renders cancelled and other appointment status labels and handles unknown bookings", async () => {
        request.mockReset().mockResolvedValueOnce({ ...booking, status: "cancelled", paid: false });
        renderApp("/bookings/44", { modules: [bookingsModule] });
        expect(await screen.findByText("Cancelled")).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Take the payment" })).not.toBeInTheDocument();
        for (const [status, label] of [["arrived", "Here now"], ["done", "Done"], ["no-show", "Didn't come"]]) {
            request.mockReset().mockResolvedValueOnce({ ...booking, status });
            renderApp("/bookings/44", { modules: [bookingsModule] });
            expect(await screen.findByText(label)).toBeInTheDocument();
        }
        request.mockReset().mockRejectedValueOnce(new Error("Booking not found"));
        renderApp("/bookings/99", { modules: [bookingsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Booking not found");
    });
    it("opens the paid booking from the populated day table", async () => {
        request.mockReset();
        renderApp("/bookings/day", { modules: [bookingsModule] });
        request.mockResolvedValueOnce([{ ...booking, clientName: "Ari Vale" }]).mockResolvedValueOnce({ ...booking, clientName: "Ari Vale", clientPhone: client.phone, priceCents: 1500, paid: true });
        fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        fireEvent.click(await screen.findByRole("link", { name: "Ari Vale" }));
        expect(await screen.findByText("15.00, paid")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/bookings/44");
        expect(screen.queryByRole("link", { name: "Take the payment" })).not.toBeInTheDocument();
        expect(screen.getByText("Booked")).toHaveAttribute("data-status", "booked");
    });
    it("handles successful and rejected cancellation requests", async () => {
        setup();
        await screen.findByLabelText("Client");
        request.mockResolvedValueOnce(booking).mockResolvedValueOnce([booking]);
        await fillAndSubmit();
        request.mockRejectedValueOnce(new Error("Cancel failed"));
        fireEvent.click(await screen.findByRole("button", { name: "Cancel booking 10:00" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Cancel failed");
    });
});
