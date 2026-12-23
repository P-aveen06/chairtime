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
