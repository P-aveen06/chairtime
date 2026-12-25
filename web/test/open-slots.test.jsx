import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import module from "../src/modules/open-slots/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);
const staff = [{ id: 3, name: "Asha Rao" }, { id: 4, name: "Zoe Chen" }];
const services = [{ id: 8, name: "Haircut" }, { id: 9, name: "Color" }];
function setup({ staffResult = staff, serviceResult = services } = {}) {
    request.mockReset().mockImplementation((method, path) => {
        if (path === "/staff") return Promise.resolve(staffResult);
        if (path === "/services") return Promise.resolve(serviceResult);
        return Promise.resolve([]);
    });
    renderApp("/open-slots", { modules: [module] });
}
async function fillAndFind({ member = "Asha Rao", service = "Haircut", date = "2027-01-04" } = {}) {
    await screen.findByRole("heading", { name: "Open slots" });
    fireEvent.change(screen.getByLabelText("Staff member"), { target: { value: member } });
    fireEvent.change(screen.getByLabelText("Service"), { target: { value: service } });
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: date } });
    fireEvent.click(screen.getByRole("button", { name: "Find times" }));
}

describe("Open slots", () => {
    it("registers Free times at order 6 and renders the linked page fields and button", async () => {
        expect(module.menu).toEqual({ label: "Free times", to: "/open-slots", order: 6 });
        expect(module.routes.map((route) => route.path)).toEqual(["/open-slots"]);
        setup();
        fireEvent.click(screen.getByRole("link", { name: "Free times" }));
        expect(await screen.findByRole("heading", { name: "Open slots" })).toBeInTheDocument();
        for (const label of ["Staff member", "Service", "Date"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Find times" })).toBeInTheDocument();
    });
    it("loads name suggestions and displays returned times earliest first", async () => {
        request.mockReset().mockImplementation((method, path) => {
            if (path === "/staff") return Promise.resolve(staff);
            if (path === "/services") return Promise.resolve(services);
            return Promise.resolve(["09:30", "09:00", "09:15"]);
        });
        renderApp("/open-slots", { modules: [module] });
        await screen.findByRole("heading", { name: "Open slots" });
        for (const [label, expected] of [["Staff member", ["Asha Rao", "Zoe Chen"]], ["Service", ["Haircut", "Color"]]]) {
            const input = screen.getByLabelText(label);
            const list = document.getElementById(input.getAttribute("list"));
            expect(Array.from(list.querySelectorAll("option"), (option) => option.value)).toEqual(expected);
        }
        await fillAndFind();
        await screen.findByText("09:30");
        expect(request).toHaveBeenCalledWith("GET", "/staff/3/open-slots?date=2027-01-04&serviceId=8");
        expect(screen.getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["09:00", "09:15", "09:30"]);
    });
    it("shows the empty-day message", async () => {
        setup();
        await fillAndFind();
        expect(await screen.findByText("No free times on this day.")).toBeInTheDocument();
    });
    it("shows unmatched staff and service messages", async () => {
        setup();
        await fillAndFind({ member: "Nobody" });
        expect(await screen.findByRole("alert")).toHaveTextContent("No staff member with that name");
        cleanup(); setup();
        await fillAndFind({ service: "Unknown" });
        expect(await screen.findByRole("alert")).toHaveTextContent("No service with that name");
    });
    it("shows staff and service loading failures", async () => {
        request.mockReset().mockImplementation((method, path) => path === "/staff" ? Promise.reject(new Error("Staff failed")) : Promise.resolve(services));
        renderApp("/open-slots", { modules: [module] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Staff failed");
        cleanup();
        request.mockReset().mockImplementation((method, path) => path === "/services" ? Promise.reject(new Error("Services failed")) : Promise.resolve(staff));
        renderApp("/open-slots", { modules: [module] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Services failed");
    });
    it("shows lookup failure and retains entered values", async () => {
        setup();
        await screen.findByRole("heading", { name: "Open slots" });
        fireEvent.change(screen.getByLabelText("Staff member"), { target: { value: "Asha Rao" } });
        fireEvent.change(screen.getByLabelText("Service"), { target: { value: "Haircut" } });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-04" } });
        request.mockRejectedValueOnce(new Error("Slots failed"));
        fireEvent.click(screen.getByRole("button", { name: "Find times" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Slots failed");
        expect(screen.getByLabelText("Staff member")).toHaveValue("Asha Rao");
        expect(screen.getByLabelText("Service")).toHaveValue("Haircut");
        expect(screen.getByLabelText("Date")).toHaveValue("2027-01-04");
    });
});
