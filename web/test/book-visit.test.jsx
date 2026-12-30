import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import bookModule from "../src/modules/book-visit/index.jsx";
import { readChosen, visitAddress } from "../src/modules/book-visit/visit-address.js";
import { renderApp } from "./support.jsx";
import { addDays, addMinutes, mondayOf, todayText } from "../src/dates.js";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

const service = { id: 4, name: "Beard trim", minutes: 20, priceCents: 1500 };
const person = { id: 8, name: "Luz North", title: "Stylist" };
function setup(path = "/book", services = [service], staff = [person], slots = [], clients = []) {
    cleanup();
    request.mockReset().mockImplementation((_method, path) => {
        if (path === "/services") return Promise.resolve(services);
        if (path === "/staff") return Promise.resolve(staff);
        if (path === "/clients") return Promise.resolve(clients);
        if (path.includes("free-days")) return Promise.resolve(Array.from({ length: 7 }, (_, index) => {
            const states = ["open", "full", "closed", "closed", "closed", "closed", "closed"];
            return { date: `2027-01-${String(index + 4).padStart(2, "0")}`, state: states[index], count: index === 0 ? 12 : 0 };
        }));
        if (path.includes("open-slots")) return Promise.resolve(slots);
        return Promise.resolve([]);
    });
    renderApp(path, { modules: [bookModule] });
}

describe("Book visit", () => {
    it("reads and writes ordered address choices", () => {
        expect(visitAddress({ service: "1", staff: "2", date: "", start: "9", client: "3" })).toBe("/book?service=1&staff=2&start=9&client=3");
        expect(readChosen(new URLSearchParams("service=1"))).toEqual({ service: "1", staff: "", date: "", start: "", client: "" });
        expect(readChosen(new URLSearchParams(""))).toEqual({ service: "", staff: "", date: "", start: "", client: "" });
    });
    it("registers a menu-free route and shows service choices and empty summary", async () => {
        expect(bookModule.menu).toBeUndefined();
        expect(bookModule.routes.map((route) => route.path)).toEqual(["/book"]);
        setup();
        expect(await screen.findByRole("heading", { name: "What will it be?" })).toBeInTheDocument();
        expect(screen.getByText("Nothing chosen yet")).toBeInTheDocument();
        const list = document.querySelector(".book-steps");
        expect(list).toHaveClass("book-steps");
        expect([...list.children].map((li) => li.textContent)).toEqual(["1Service", "2Person", "3Time", "4Client"]);
        expect(list.children[0]).toHaveAttribute("aria-current", "step");
        expect(list.children[0]).toHaveAttribute("data-done", "false");
        expect(list.querySelector("span")).toHaveAttribute("aria-hidden", "true");
        const card = await screen.findByRole("link", { name: /Beard trim/ });
        expect(card).toHaveClass("choice-card");
        expect(card.closest("ul")).toHaveClass("choice-cards");
        expect(screen.getByRole("complementary")).toHaveClass("card", "visit-summary");
        expect(screen.getByText("Your visit")).toBeInTheDocument();
    });
    it("renders both empty-list messages", async () => {
        setup("/book", [], []);
        expect(await screen.findByText("No services yet")).toBeInTheDocument();
        expect(screen.getByText("Add what you offer on the Services page first.")).toBeInTheDocument();
        expect(screen.getByText("No staff yet")).toBeInTheDocument();
        expect(screen.getByText("Add the people who work here on the Staff page first.")).toBeInTheDocument();
    });
    it("chooses service and person, then offers the later step", async () => {
        setup();
        fireEvent.click(await screen.findByRole("link", { name: /Beard trim/ }));
        expect(await screen.findByRole("heading", { name: "With whom?" })).toBeInTheDocument();
        expect(screen.getByText("20 min")).toBeInTheDocument();
        expect(screen.getByText("15.00")).toBeInTheDocument();
        fireEvent.click(await screen.findByRole("link", { name: /Luz North/ }));
        expect(await screen.findByText((_, element) => element.tagName === "P" && element.textContent === "Choose the rest on the Bookings page.")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Bookings page" })).toHaveAttribute("href", "/bookings");
        expect(screen.getByText("Stylist")).toBeInTheDocument();
        expect(window.location.search).toContain("service=4");
        expect(window.location.search).toContain("staff=8");
    });
    it("searches clients by case-insensitive name and phone and shows no-results text", async () => {
        setup("/book?service=4&staff=8&date=2027-01-04&start=09%3A00", [service], [person], [], [{ id: 21, name: "Ari Vale", phone: "555-2201", email: "ari@example.test" }, { id: 22, name: "Client 01", phone: "555-1001", email: "" }]);
        await screen.findByRole("heading", { name: "For whom?" });
        fireEvent.change(screen.getByRole("textbox", { name: "Find a client" }), { target: { value: "555-2201" } });
        expect(screen.getByRole("link", { name: /Ari Vale/ })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /Client 01/ })).not.toBeInTheDocument();
        fireEvent.change(screen.getByRole("textbox", { name: "Find a client" }), { target: { value: "aRI" } });
        expect(screen.getByRole("link", { name: /Ari Vale/ })).toBeInTheDocument();
        fireEvent.change(screen.getByRole("textbox", { name: "Find a client" }), { target: { value: "zzz" } });
        expect(screen.getByText("Nobody found. Add a new client below.")).toBeInTheDocument();
    });
    it("limits client cards to eight and reports overflow", async () => {
        const clients = Array.from({ length: 11 }, (_, index) => ({ id: index + 1, name: `Client ${index + 1}`, phone: `555-${index + 1}`, email: "" }));
        setup("/book?service=4&staff=8&date=2027-01-04&start=09%3A00", [service], [person], [], clients);
        await screen.findByRole("heading", { name: "For whom?" });
        expect(document.querySelectorAll(".choice-cards .choice-card")).toHaveLength(8);
        expect(screen.getByText("And 3 more. Type a name or a phone number.")).toBeInTheDocument();
    });
    it("adds a client, reloads the list before navigating, and shows API errors", async () => {
        const created = { id: 30, name: "Noor Aziz", phone: "555-3000", email: "noor@example.test" };
        let clientGets = 0;
        const clientCalls = [];
        request.mockImplementation((method, path) => {
            if (path === "/services") return Promise.resolve([service]);
            if (path === "/staff") return Promise.resolve([person]);
            if (method === "POST" && path === "/clients") { clientCalls.push("POST"); return Promise.resolve(created); }
            if (path === "/clients") { clientCalls.push("GET"); clientGets += 1; return Promise.resolve(clientGets > 1 ? [created] : []); }
            return Promise.resolve([]);
        });
        renderApp("/book?service=4&staff=8&date=2027-01-04&start=09%3A00", { modules: [bookModule] });
        await screen.findByRole("heading", { name: "For whom?" });
        fireEvent.change(screen.getByRole("textbox", { name: "New name" }), { target: { value: "Noor Aziz" } });
        fireEvent.change(screen.getByRole("textbox", { name: "Phone" }), { target: { value: "555-3000" } });
        fireEvent.change(screen.getByRole("textbox", { name: "Email" }), { target: { value: "noor@example.test" } });
        fireEvent.click(screen.getByRole("button", { name: "Add and choose" }));
        expect(await screen.findByText("Noor Aziz")).toBeInTheDocument();
        expect(clientGets).toBeGreaterThan(1);
        expect(window.location.search).toContain("client=30");
        expect(screen.getByText("Noor Aziz")).toBeInTheDocument();
        expect(screen.getByText("555-3000")).toBeInTheDocument();
        expect(clientCalls).toEqual(["GET", "POST", "GET"]);

        setup("/book?service=4&staff=8&date=2027-01-04&start=09%3A00");
        request.mockImplementation((method, path) => {
            if (path === "/services") return Promise.resolve([service]);
            if (path === "/staff") return Promise.resolve([person]);
            if (method === "POST" && path === "/clients") return Promise.reject(new Error("Phone is already used"));
            if (path === "/clients") return Promise.resolve([]);
            return Promise.resolve([]);
        });
        fireEvent.click(await screen.findByRole("button", { name: "Add and choose" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Phone is already used");
    });
    it("keeps the created client when the refreshed list does not contain it", async () => {
        const created = { id: 31, name: "Noor Aziz", phone: "555-3000", email: "noor@example.test" };
        request.mockImplementation((method, path) => {
            if (path === "/services") return Promise.resolve([service]);
            if (path === "/staff") return Promise.resolve([person]);
            if (method === "POST" && path === "/clients") return Promise.resolve(created);
            if (path === "/clients") return Promise.resolve([]);
            return Promise.resolve([]);
        });
        renderApp("/book?service=4&staff=8&date=2027-01-04&start=09%3A00", { modules: [bookModule] });
        await screen.findByRole("heading", { name: "For whom?" });
        fireEvent.change(screen.getByRole("textbox", { name: "New name" }), { target: { value: created.name } });
        fireEvent.change(screen.getByRole("textbox", { name: "Phone" }), { target: { value: created.phone } });
        fireEvent.click(screen.getByRole("button", { name: "Add and choose" }));
        expect(await screen.findByText("Noor Aziz")).toBeInTheDocument();
        expect(screen.getByText("555-3000")).toBeInTheDocument();
        expect(window.location.search).toContain("client=31");
    });
    it("shows the required-name validation message when submitted empty", async () => {
        setup("/book?service=4&staff=8&date=2027-01-04&start=09%3A00");
        request.mockImplementation((method, path) => {
            if (path === "/services") return Promise.resolve([service]);
            if (path === "/staff") return Promise.resolve([person]);
            if (method === "POST" && path === "/clients") return Promise.reject(new Error("name is required"));
            if (path === "/clients") return Promise.resolve([]);
            return Promise.resolve([]);
        });
        fireEvent.click(await screen.findByRole("button", { name: "Add and choose" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("name is required");
    });
    it("shows selected client in the visit and the Check placeholder", async () => {
        const client = { id: 30, name: "Noor Aziz", phone: "555-3000", email: "" };
        setup("/book?service=4&staff=8&date=2027-01-04&start=09%3A00&client=30", [service], [person], [], [client]);
        expect(await screen.findByRole("heading", { name: "Check" })).toBeInTheDocument();
        expect(screen.getByText("Noor Aziz")).toBeInTheDocument();
        expect(screen.getByText("555-3000")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Bookings page" })).toBeInTheDocument();
    });
    it("shows the client step elements in order and keeps the summary beside it", async () => {
        setup("/book?service=4&staff=8&date=2027-01-04&start=09%3A00");
        await screen.findByRole("heading", { name: "For whom?" });
        const card = document.querySelector(".with-side > .card:first-child");
        expect([...card.children].filter((element) => ["H2", "H3"].includes(element.tagName)).map((element) => element.textContent)).toEqual(["For whom?", "New here?"]);
        expect(card.querySelector(".choice-cards")).toBeNull();
        expect(card.querySelector("form")).toBeInTheDocument();
        expect(card.nextElementSibling).toHaveClass("visit-summary");
        expect(screen.queryByRole("heading", { name: "Check" })).not.toBeInTheDocument();
    });
    it("provides UTC date helpers", () => {
        expect(addDays("2027-01-04", 7)).toBe("2027-01-11");
        expect(mondayOf("2027-01-10")).toBe("2027-01-04");
        expect(mondayOf("2027-01-04")).toBe("2027-01-04");
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2027-01-04T23:00:00Z"));
        expect(todayText()).toBe("2027-01-04");
        vi.useRealTimers();
        expect(addMinutes("15:15", 45)).toBe("16:00");
    });
    it("renders the chosen week, day states and time links", async () => {
        setup("/book?service=4&staff=8&date=2027-01-04", [service], [person], ["10:00"]);
        expect(await screen.findByRole("heading", { name: "When?" })).toBeInTheDocument();
        expect(screen.getByText("Week of Monday 4 January")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/staff/8/free-days?serviceId=4&from=2027-01-04&days=7");
        const open = await screen.findByRole("link", { name: /Mon\s*4\s*12 free/ });
        expect(open).toHaveClass("book-day");
        expect(open).toHaveAttribute("aria-current", "date");
        expect(open.querySelectorAll("span")).toHaveLength(2);
        expect(open.querySelector("strong")).toHaveTextContent("4");
        expect([...document.querySelectorAll("span.book-day")].some((day) => day.textContent.includes("full"))).toBe(true);
        expect([...document.querySelectorAll("span.book-day")].some((day) => day.textContent.includes("closed"))).toBe(true);
        expect(await screen.findByRole("heading", { name: "Free times on Monday 4 January" })).toBeInTheDocument();
        const time = screen.getByRole("link", { name: "10:00" });
        expect(time).toHaveClass("book-time");
        expect(document.querySelector(".book-days")).toBeInTheDocument();
        expect(document.querySelector(".book-times")).toBeInTheDocument();
        expect(document.querySelector(".week-bar").nextElementSibling).toBe(document.querySelector(".book-days"));
        fireEvent.click(time);
        expect(window.location.search).toContain("start=10%3A00");
        expect(await screen.findByText("10:00 to 10:20")).toBeInTheDocument();
        expect(screen.getByText("Monday 4 January")).toBeInTheDocument();
        const timeStep = screen.getByRole("link", { name: "3Time" });
        expect(timeStep).toHaveAttribute("href", expect.stringContaining("date=2027-01-04"));
        fireEvent.click(timeStep);
        expect(await screen.findByRole("heading", { name: "When?" })).toBeInTheDocument();
    });
    it("navigates weeks and displays the empty time state", async () => {
        setup("/book?service=4&staff=8&date=2027-01-04");
        await screen.findByRole("heading", { name: "When?" });
        fireEvent.click(screen.getByRole("button", { name: "Next week" }));
        expect(screen.getByText("Week of Monday 11 January")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
        expect(screen.getByText("Week of Monday 4 January")).toBeInTheDocument();
        expect(await screen.findByRole("heading", { name: "No free times on Monday 4 January" })).toBeInTheDocument();
        expect(screen.getAllByText("closed").length).toBeGreaterThan(0);
        setup("/book?service=4&staff=8");
        expect(await screen.findByText("Choose a day to see the free times.")).toBeInTheDocument();
    });
    it("ignores invalid service and reopens service without retaining later choices", async () => {
        setup("/book?service=bad&staff=8", [service], [person]);
        expect(await screen.findByRole("heading", { name: "What will it be?" })).toBeInTheDocument();
        expect(screen.getByText("Nothing chosen yet")).toBeInTheDocument();
        setup("/book?service=4&staff=8", [service], [person]);
        const serviceStep = await screen.findByRole("link", { name: /Service/ });
        fireEvent.click(serviceStep);
        expect(await screen.findByRole("heading", { name: "What will it be?" })).toBeInTheDocument();
        expect(window.location.search).toBe("");
    });
});
