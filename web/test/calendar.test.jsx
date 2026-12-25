import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import calendarModule from "../src/modules/calendar/index.jsx";
import { minutesOf, todayText } from "../src/dates.js";
import bookingModule from "../src/modules/book-visit/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

const person = (id, name, visits = []) => ({ id, name, title: "Barber", start: "09:00", end: "17:00", visits });
const visit = (id, start, end, status = "booked", paid = false) => ({ id, staffId: 1, serviceId: 2, start, end, status, paid, clientName: "Ari Vale", serviceName: "Beard trim" });

function setup(payload, path = "/calendar?date=2027-01-04") {
    request.mockReset().mockResolvedValue(payload);
    renderApp(path, { modules: [calendarModule] });
}

describe("Calendar module", () => {
    it("converts a time to minutes", () => expect(minutesOf("09:15")).toBe(555));

    it("renders separate visit totals for one and two visits", async () => {
        setup({ visitCount: 1, expectedCents: 1500, hereCount: 0, staff: [], date: "2027-01-04" });
        const oneNumbers = await screen.findByText((_content, element) => element?.matches(".day-numbers span") && element.textContent === "1 visit");
        expect(oneNumbers).toBeInTheDocument();
        expect(screen.getByText((_content, element) => element?.matches(".day-numbers span") && element.textContent === "15.00 expected")).toBeInTheDocument();
        expect(screen.getByText((_content, element) => element?.matches(".day-numbers span") && element.textContent === "0 here now")).toBeInTheDocument();
        cleanup();
        setup({ visitCount: 2, expectedCents: 4250, hereCount: 1, staff: [], date: "2027-01-04" });
        const twoNumbers = await screen.findByText((_content, element) => element?.matches(".day-numbers span") && element.textContent === "2 visits");
        expect(twoNumbers).toBeInTheDocument();
        expect(screen.getByText((_content, element) => element?.matches(".day-numbers span") && element.textContent === "42.50 expected")).toBeInTheDocument();
        expect(screen.getByText((_content, element) => element?.matches(".day-numbers span") && element.textContent === "1 here now")).toBeInTheDocument();
    });

    it.each([
        ["2027-01-04", "Next day", "Tuesday 5 January"],
        ["2027-01-05", "Previous day", "Monday 4 January"],
        ["2027-01-01", "Previous day", "Thursday 31 December"],
        ["2027-01-31", "Next day", "Monday 1 February"],
    ])("navigates from %s using %s", async (date, action, heading) => {
        setup({ staff: [] }, `/calendar?date=${date}`);
        fireEvent.click(await screen.findByRole("link", { name: action }));
        expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    });

    it("Today removes the date and booking link preserves it", async () => {
        setup({ staff: [] });
        fireEvent.click(await screen.findByRole("link", { name: "Today" }));
        await waitFor(() => expect(window.location.pathname + window.location.search).toBe("/calendar"));
        cleanup();
        setup({ staff: [] });
        expect(await screen.findByRole("link", { name: "Book on this day" })).toHaveAttribute("href", "/book?date=2027-01-04");
    });

    it("shows that day's free times on the booking page", async () => {
        request.mockReset().mockImplementation((_method, path) => {
            if (path === "/services") return Promise.resolve([{ id: 4, name: "Beard trim", minutes: 20, priceCents: 1500 }]);
            if (path === "/staff") return Promise.resolve([{ id: 8, name: "Luz North", title: "Stylist" }]);
            if (path.includes("free-days")) return Promise.resolve(Array.from({ length: 7 }, (_, index) => ({ date: `2027-01-${String(index + 4).padStart(2, "0")}`, state: index === 0 ? "open" : "closed", count: index === 0 ? 2 : 0 })));
            return Promise.resolve(["10:30"]);
        });
        renderApp("/book?service=4&staff=8&date=2027-01-04", { modules: [calendarModule, bookingModule] });
        expect(await screen.findByRole("heading", { name: "Free times on Monday 4 January" })).toBeInTheDocument();
        expect(await screen.findByRole("link", { name: "10:30" })).toBeInTheDocument();
    });

    it("renders ordered person columns, hours and positioned visits", async () => {
        setup({ staff: [person(1, "Luz North", [visit(10, "08:30", "09:00")]), person(2, "Mira East", [visit(11, "10:00", "10:30")])] });
        expect(await screen.findByRole("heading", { name: "Monday 4 January" })).toBeInTheDocument();
        const calendar = document.querySelector(".calendar");
        expect(calendar.firstElementChild).toHaveClass("calendar-hours");
        expect(calendar.firstElementChild).toHaveAttribute("aria-hidden", "true");
        expect(screen.getAllByText(/Luz North|Mira East/).map((node) => node.textContent)).toContain("Luz North");
        const columns = document.querySelectorAll(".calendar-person");
        expect(columns).toHaveLength(2);
        expect(columns[0]).toHaveTextContent("Luz North");
        expect(columns[0]).toHaveTextContent("Barber, 09:00 to 17:00");
        expect(columns[0].querySelector(".visit")).toHaveAttribute("href", "/bookings/10");
        expect(columns[0].querySelector(".visit").style.getPropertyValue("--from")).toBe("30");
        expect(columns[0].querySelector(".visit").style.getPropertyValue("--length")).toBe("30");
        expect(calendar.querySelector(".calendar-hours").textContent).toContain("09:00");
        expect(calendar.querySelector(".calendar-hours").textContent).toContain("18:00");
    });

    it("shows working, day-off, and not-working status with closed spans", async () => {
        setup({ staff: [{ ...person(1, "Luz North", [visit(10, "11:00", "11:30")]), start: "10:00", end: "16:00" }, { ...person(2, "Mira East"), start: null, end: null, working: false }, { ...person(3, "Day Off"), start: null, end: null, working: false, dayOff: true }] });
        expect(await screen.findByText("Barber, 10:00 to 16:00")).toBeInTheDocument();
        const columns = document.querySelectorAll(".calendar-person");
        expect(columns[0].querySelectorAll(".closed")).toHaveLength(2);
        expect(columns[1].querySelector("p")).toHaveTextContent("not working");
        expect(columns[1].querySelectorAll(".closed")).toHaveLength(1);
        expect(columns[2].querySelector("p")).toHaveTextContent("day off");
        expect(columns[2].querySelectorAll(".closed")).toHaveLength(1);
    });

    it("uses the calendar edge and keeps visits after closed blocks", async () => {
        setup({ staff: [{ ...person(1, "Luz North", [visit(10, "10:00", "10:30")]), start: "09:00", end: "16:00" }, { ...person(2, "Day Off", [visit(11, "11:00", "11:30")]), start: null, end: null, working: false, dayOff: true }] });
        expect(await screen.findByText("Barber, 09:00 to 16:00")).toBeInTheDocument();
        const columns = document.querySelectorAll(".calendar-person");
        expect(columns[0].querySelectorAll(".closed")).toHaveLength(1);
        expect(columns[1].querySelectorAll(".closed")).toHaveLength(1);
        expect(columns[1].querySelector(".calendar-day").children[1]).toHaveClass("visit");
    });

    it.each([["arrived", false, "Here now"], ["done", false, "Done"], ["no-show", false, "Didn't come"], ["booked", true, "Paid"]])("shows %s status", async (status, paid, label) => {
        setup({ staff: [person(1, "Luz North", [visit(10, "10:00", "10:30", status, paid)])] });
        expect(await screen.findByText(label, { selector: "em" })).toBeInTheDocument();
    });

    it("omits status for an unpaid booked visit and respects selected dates", async () => {
        setup({ staff: [person(1, "Luz North", [visit(10, "10:00", "10:30")])] });
        expect(await screen.findByRole("link", { name: /Ari Vale/ })).toBeInTheDocument();
        expect(document.querySelector(".visit em")).toBeNull();
        fireEvent.change(screen.getByLabelText("Day to show"), { target: { value: "2027-01-05" } });
        expect(await screen.findByRole("heading", { name: "Tuesday 5 January" })).toBeInTheDocument();
    });

    it("shows the empty staff explanation and defaults to today", async () => {
        setup({ staff: [] }, "/calendar");
        expect(await screen.findByText("No staff yet")).toBeInTheDocument();
        expect(screen.getByText("Add the people who work here on the Staff page. Each one gets a column.")).toBeInTheDocument();
        expect(screen.getByLabelText("Day to show")).toHaveValue(todayText());
    });

    it("opens a visit and marks the client here", async () => {
        const booking = { id: 10, date: "2027-01-04", clientName: "Ari Vale", serviceName: "Beard trim", staffName: "Luz North", start: "10:00", status: "booked" };
        request.mockReset().mockResolvedValueOnce({ staff: [person(1, "Luz North", [visit(10, "10:00", "10:30")])] }).mockResolvedValueOnce(booking);
        renderApp("/calendar?date=2027-01-04", { modules: [calendarModule] });
        fireEvent.click(await screen.findByRole("link", { name: /Ari Vale/ }));
        expect(await screen.findByText("Beard trim with Luz North")).toBeInTheDocument();
        request.mockResolvedValueOnce({ ...booking, status: "arrived" });
        fireEvent.click(screen.getByRole("button", { name: "Client is here" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/bookings/10/status", { status: "arrived" }));
    });
});
