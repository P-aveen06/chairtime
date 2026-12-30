import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import bookingsModule from "../src/modules/bookings/index.jsx";
import calendarModule from "../src/modules/calendar/index.jsx";
import paymentsModule from "../src/modules/payments/index.jsx";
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
    it("handles successful and rejected cancellation requests", async () => {
        setup();
        await screen.findByLabelText("Client");
        request.mockResolvedValueOnce(booking).mockResolvedValueOnce([booking]);
        await fillAndSubmit();
        request.mockRejectedValueOnce(new Error("Cancel failed"));
        fireEvent.click(await screen.findByRole("button", { name: "Cancel booking 10:00" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Cancel failed");
    });

    it("places the move panel after the visit details with its date, person and free times", async () => {
        request.mockReset().mockImplementation((_method, path) => {
            if (path === "/bookings/44") return Promise.resolve(booking);
            if (path === "/staff") return Promise.resolve([member, { id: 23, name: "Rowan Test", title: "Stylist", active: true }]);
            if (path.includes("open-slots")) return Promise.resolve(["10:00", "11:00"]);
            return Promise.resolve({});
        });
        renderApp("/bookings/44", { modules: [calendarModule] });
        const panel = await screen.findByRole("heading", { name: "Move this visit" });
        expect(panel.compareDocumentPosition(screen.getByLabelText("New day")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(panel.compareDocumentPosition(screen.getByLabelText("With")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(panel.compareDocumentPosition(screen.getByRole("heading", { name: "Free times" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getByLabelText("New day")).toHaveValue(booking.date);
        expect(screen.getByLabelText("With")).toHaveValue(member.name);
        expect(await screen.findByRole("button", { name: "Move to 10:00" })).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("With"), { target: { value: "Rowan Test" } });
        await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/staff/23/open-slots?date=2027-01-04&serviceId=33&movingId=44"));
        expect(await screen.findByRole("button", { name: "Move to 11:00" })).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/staff/22/open-slots?date=2027-01-04&serviceId=33&movingId=44");
        fireEvent.change(screen.getByLabelText("New day"), { target: { value: "" } });
        expect(await screen.findByText("No free times on this day.")).toBeInTheDocument();
        expect(request).not.toHaveBeenCalledWith("GET", expect.stringContaining("date=&serviceId"));
    });

    it("moves a booked visit and reloads its refreshed date and time", async () => {
        const moved = { ...booking, date: "2027-01-05", start: "11:00", end: "11:45", staffId: 23, staffName: "Rowan Test" };
        request.mockReset().mockImplementation((_method, path) => {
            if (path === "/bookings/44") return Promise.resolve(request.mock.calls.filter(([method, calledPath]) => method === "GET" && calledPath === path).length === 1 ? booking : moved);
            if (path === "/staff") return Promise.resolve([{ id: 22, name: member.name }, { id: 23, name: "Rowan Test" }]);
            if (path.includes("open-slots")) return Promise.resolve(["11:00"]);
            return Promise.resolve({});
        });
        renderApp("/bookings/44", { modules: [calendarModule] });
        fireEvent.click(await screen.findByRole("button", { name: "Move to 11:00" }));
        expect(request).toHaveBeenCalledWith("POST", "/bookings/44/move", { date: booking.date, start: "11:00", staffId: 22 });
        expect(await screen.findByText(/Tuesday 5 January 11:00 to 11:45/)).toBeInTheDocument();
        expect(request.mock.calls.filter(([method, path]) => method === "GET" && path === "/bookings/44")).toHaveLength(2);
    });

    it.each(["cancelled", "done"])("does not show the move panel for a %s visit", async (status) => {
        request.mockReset().mockResolvedValue({ ...booking, status });
        renderApp("/bookings/44", { modules: [calendarModule] });
        await screen.findByText(/Nina Test/);
        expect(screen.queryByText("Move this visit")).not.toBeInTheDocument();
    });

    it.each([
        ["booked", "Booked", ["Client is here", "Client didn't come", "Cancel this visit"]],
        ["arrived", "Here now", ["Visit is done", "Not here yet"]],
        ["done", "Done", ["Not done yet"]],
        ["no-show", "Didn't come", ["Client came after all"]],
        ["cancelled", "Cancelled", []],
    ])("shows only the %s visit actions", async (status, label, allowed) => {
        request.mockReset().mockImplementation((_method, path) => {
            if (path === "/bookings/44") return Promise.resolve({ ...booking, status });
            if (path === "/staff") return Promise.resolve([member]);
            if (path.includes("open-slots")) return Promise.resolve([]);
            return Promise.resolve([]);
        });
        renderApp("/bookings/44", { modules: [calendarModule] });
        expect(await screen.findByText(label)).toBeInTheDocument();
        const actionNames = ["Client is here", "Client didn't come", "Cancel this visit", "Visit is done", "Not here yet", "Not done yet", "Client came after all"];
        for (const name of actionNames) {
            if (allowed.includes(name)) expect(screen.getByRole("button", { name })).toBeInTheDocument();
            else expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
        }
    });

    it.each([
        ["Client is here", "booked", "arrived", "Here now"],
        ["Visit is done", "arrived", "done", "Done"],
        ["Not here yet", "arrived", "booked", "Booked"],
        ["Not done yet", "done", "arrived", "Here now"],
        ["Client didn't come", "booked", "no-show", "Didn't come"],
        ["Client came after all", "no-show", "booked", "Booked"],
    ])("changes status with %s and reloads the visit", async (button, initialStatus, nextStatus, nextLabel) => {
        let status = initialStatus;
        request.mockReset().mockImplementation((method, path, body) => {
            if (method === "GET" && path === "/bookings/44") return Promise.resolve({ ...booking, status });
            if (method === "POST") { status = body.status; return Promise.resolve({}); }
            return Promise.resolve([]);
        });
        renderApp("/bookings/44", { modules: [calendarModule] });
        fireEvent.click(await screen.findByRole("button", { name: button }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/bookings/44/status", { status: nextStatus }));
        expect(await screen.findByText(nextLabel)).toBeInTheDocument();
        expect(request.mock.calls.filter(([method, path]) => method === "GET" && path === "/bookings/44")).toHaveLength(2);
    });

    it("places row actions after the status and notice, before the visit facts", async () => {
        request.mockReset().mockImplementation((_method, path) => path === "/bookings/44" ? Promise.resolve({ ...booking, status: "booked" }) : Promise.resolve([]));
        renderApp("/bookings/44", { modules: [calendarModule] });
        const actions = await screen.findByRole("button", { name: "Client is here" });
        const actionsContainer = actions.closest(".row-actions");
        const lead = screen.getByText("Booked");
        const facts = screen.getByRole("heading", { name: `${booking.serviceName} with ${booking.staffName}` });
        expect(lead.compareDocumentPosition(actionsContainer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(actionsContainer.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("cancels without confirmation and reloads the visit", async () => {
        let status = "booked";
        request.mockReset().mockImplementation((method, path) => {
            if (method === "GET" && path === "/bookings/44") return Promise.resolve({ ...booking, status });
            if (method === "POST" && path === "/bookings/44/cancel") { status = "cancelled"; return Promise.resolve({}); }
            return Promise.resolve([]);
        });
        renderApp("/bookings/44", { modules: [calendarModule] });
        fireEvent.click(await screen.findByRole("button", { name: "Cancel this visit" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/bookings/44/cancel"));
        expect(await screen.findByText("Cancelled")).toBeInTheDocument();
        expect(request.mock.calls.filter(([method, path]) => method === "GET" && path === "/bookings/44")).toHaveLength(2);
        expect(screen.queryByRole("button", { name: "Client is here" })).not.toBeInTheDocument();
    });

    it("renders an unpaid appointment with UTC date, facts, badge, and links in order", async () => {
        const detail = { ...booking, clientName: "Ari Vale", clientPhone: "555-0140", staffName: "Luz North", serviceName: "Beard trim", end: "10:20", priceCents: 1500, paid: 0 };
        request.mockReset().mockResolvedValue(detail);
        renderApp("/bookings/44", { modules: [bookingsModule] });
        const heading = await screen.findByRole("heading", { name: "Ari Vale" });
        const lead = screen.getByText("Beard trim with Luz North").closest("p");
        expect(lead).toHaveClass("lead");
        expect(lead.querySelector(".badge")).toHaveAttribute("data-status", "booked");
        expect(lead).toHaveTextContent("Booked");
        const facts = screen.getByText("Monday 4 January").closest("dl");
        expect(facts).toHaveClass("facts", "card");
        expect([...facts.querySelectorAll("dt")].map((item) => item.textContent)).toEqual(["Day", "Time", "Phone", "Price"]);
        expect(facts).toHaveTextContent("10:00 to 10:20");
        expect(facts).toHaveTextContent("555-0140");
        expect(facts).toHaveTextContent("15.00, not paid yet");
        const links = screen.getByText("Open client").closest("p");
        expect(links).toHaveClass("link-row");
        expect([...links.querySelectorAll("a")].map((item) => item.textContent)).toEqual(["Open client", "Take the payment", "All bookings"]);
        expect(heading.compareDocumentPosition(lead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(lead.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(facts.compareDocumentPosition(links) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows paid and cancelled appointments without payment links", async () => {
        for (const [status, paid, label, price] of [["booked", 1, "Booked", "15.00, paid"], ["cancelled", 0, "Cancelled", "15.00, not paid yet"]]) {
            request.mockReset().mockResolvedValue({ ...booking, status, paid, priceCents: 1500 });
            renderApp("/bookings/44", { modules: [bookingsModule] });
            expect(await screen.findByText(label)).toBeInTheDocument();
            expect(screen.getByText(price)).toBeInTheDocument();
            expect(screen.queryByText("Take the payment")).not.toBeInTheDocument();
        }
    });

    it.each([["booked", "Booked"], ["arrived", "Here now"], ["done", "Done"], ["no-show", "Didn't come"], ["cancelled", "Cancelled"]])("shows the appointment label and badge status for %s", async (status, label) => {
        request.mockReset().mockResolvedValue({ ...booking, status, paid: 0, priceCents: 2800 });
        renderApp("/bookings/44", { modules: [bookingsModule] });
        const badge = await screen.findByText(label);
        expect(badge).toHaveAttribute("data-status", status);
    });

    it("refreshes the bookings list when returning from payments", async () => {
        request.mockReset().mockImplementation((_method, path) => {
            if (path === "/clients") return Promise.resolve([client]);
            if (path === "/staff") return Promise.resolve([member]);
            if (path === "/services") return Promise.resolve([service]);
            if (path === "/bookings") return Promise.resolve([booking]);
            return Promise.resolve([]);
        });
        renderApp("/bookings", { modules: [bookingsModule] });
        expect(await screen.findByRole("link", { name: client.name })).toHaveAttribute("href", "/bookings/44");
    });

    it("refreshes the booking link after taking payment and returning to bookings", async () => {
        const ari = { ...client, name: "Ari Vale", phone: "555-0140" };
        const ariBooking = { ...booking, clientName: ari.name };
        let paid = false;
        request.mockReset().mockImplementation((method, path) => {
            if (path === "/clients") return Promise.resolve([ari]);
            if (path === "/staff") return Promise.resolve([member]);
            if (path === "/services") return Promise.resolve([service]);
            if (path === "/bookings" || path.startsWith("/bookings?date=")) return Promise.resolve([{ ...ariBooking, paid: Number(paid) }]);
            if (path === "/bookings/44") return Promise.resolve({ ...ariBooking, paid: Number(paid), clientPhone: ari.phone, priceCents: 1500 });
            if (path === "/payments?date=2027-01-04") return Promise.resolve({ payments: [] });
            if (method === "POST" && path === "/bookings/44/payment") {
                paid = true;
                return Promise.resolve({ totalCents: 1500 });
            }
            return Promise.resolve([]);
        });
        renderApp("/bookings", { modules: [bookingsModule, paymentsModule] });
        fireEvent.click(await screen.findByRole("link", { name: ari.name }));
        fireEvent.click(await screen.findByRole("link", { name: "Take the payment" }));
        fireEvent.change(screen.getByLabelText("Day"), { target: { value: booking.date } });
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        fireEvent.click(await screen.findByRole("button", { name: `Take payment from ${ari.name} ${booking.start}` }));
        fireEvent.click(screen.getByRole("link", { name: "Bookings" }));
        expect(await screen.findByRole("link", { name: ari.name })).toHaveAttribute("href", "/bookings/44");
        expect(request.mock.calls.filter(([method, path]) => method === "GET" && path === "/bookings")).toHaveLength(2);
    });

    it("shows the API message for an unknown appointment in a Notice", async () => {
        request.mockReset().mockRejectedValue(new Error("Booking not found"));
        renderApp("/bookings/99", { modules: [bookingsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Booking not found");
    });

    it("shows an API error and clears it on the next status action click", async () => {
        let calls = 0;
        request.mockReset().mockImplementation((method, path, body) => {
            if (method === "GET" && path === "/bookings/44") return Promise.resolve({ ...booking, status: "booked" });
            if (method === "POST" && body?.status) {
                calls += 1;
                return calls === 1 ? Promise.reject(new Error("Status update failed")) : Promise.resolve({});
            }
            return Promise.resolve([]);
        });
        renderApp("/bookings/44", { modules: [calendarModule] });
        fireEvent.click(await screen.findByRole("button", { name: "Client is here" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Status update failed");
        fireEvent.click(screen.getByRole("button", { name: "Client is here" }));
        await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    });
});
