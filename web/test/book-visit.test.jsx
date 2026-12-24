import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import bookModule from "../src/modules/book-visit/index.jsx";
import { readChosen, visitAddress } from "../src/modules/book-visit/visit-address.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

const service = { id: 4, name: "Beard trim", minutes: 20, priceCents: 1500 };
const person = { id: 8, name: "Luz North", title: "Stylist" };
function setup(path = "/book", services = [service], staff = [person]) {
    cleanup();
    request.mockReset().mockResolvedValueOnce(services).mockResolvedValueOnce(staff);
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
