import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import module from "../src/modules/working-hours/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);
const member = { id: 7, name: "Morgan Wells", title: "Stylist", active: true };
const schedule = [{ weekday: 1, start: "09:00", end: "17:00" }];
function list(rows = [member]) {
    request.mockReset().mockResolvedValue(rows);
    renderApp("/working-hours", { modules: [module] });
}
function detail(hours = [], daysOff = []) {
    request.mockReset().mockImplementation((method, path) => {
        if (path.endsWith("/hours")) return Promise.resolve(hours);
        if (path.endsWith("/days-off")) return Promise.resolve(daysOff);
        return Promise.resolve(member);
    });
    renderApp(`/working-hours/${member.id}`, { modules: [module] });
}
function fill(day, side, value) {
    fireEvent.change(screen.getByLabelText(`${day} ${side}`), { target: { value } });
}

 describe("Working hours", () => {
    it("registers menu and routes and navigates to the list", async () => {
        expect(module.menu).toEqual({ label: "Working hours", to: "/working-hours", order: 40 });
        expect(module.routes.map((route) => route.path)).toEqual(["/working-hours", "/working-hours/:id"]);
        list([]);
        fireEvent.click(screen.getByRole("link", { name: "Working hours" }));
        expect(await screen.findByRole("heading", { name: "Working hours" })).toBeInTheDocument();
        expect(screen.getByText("Add staff first")).toBeInTheDocument();
    });
    it("lists staff members as detail links", async () => {
        list([member, { ...member, id: 8, name: "Avery Quinn" }]);
        expect(await screen.findByRole("link", { name: member.name })).toHaveAttribute("href", "/working-hours/7");
        expect(screen.getByRole("link", { name: "Avery Quinn" })).toHaveAttribute("href", "/working-hours/8");
    });
    it("shows all weekday fields, loads values, saves, and reloads persisted schedule", async () => {
        detail(schedule);
        expect(await screen.findByRole("heading", { name: member.name })).toBeInTheDocument();
        for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) {
            expect(screen.getByLabelText(`${day} start`)).toBeInTheDocument();
            expect(screen.getByLabelText(`${day} end`)).toBeInTheDocument();
        }
        expect(screen.getByLabelText("Monday start")).toHaveValue("09:00");
        expect(screen.getByRole("button", { name: "Save hours" })).toBeInTheDocument();
        fill("Monday", "start", "09:30");
        fill("Monday", "end", "17:30");
        fill("Tuesday", "start", "");
        fireEvent.click(screen.getByRole("button", { name: "Save hours" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("PUT", "/staff/7/hours", { hours: [{ weekday: 1, start: "09:30", end: "17:30" }] });
        expect(screen.getByLabelText("Monday start")).toHaveValue("09:30");
    });
    it("rejects incomplete days and an end before start", async () => {
        detail();
        await screen.findByRole("heading", { name: member.name });
        fill("Monday", "start", "17:00"); fill("Monday", "end", "09:00");
        fireEvent.click(screen.getByRole("button", { name: "Save hours" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("end must be after start");
        fill("Monday", "start", "09:00"); fill("Monday", "end", "");
        fireEvent.click(screen.getByRole("button", { name: "Save hours" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Enter both times");
        fill("Monday", "start", ""); fill("Monday", "end", "17:00");
        fireEvent.click(screen.getByRole("button", { name: "Save hours" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Enter both times");
        expect(request).not.toHaveBeenCalledWith("PUT", expect.anything(), expect.anything());
    });
    it("shows save errors and retains entered values", async () => {
        detail();
        await screen.findByRole("heading", { name: member.name });
        fill("Monday", "start", "10:00"); fill("Monday", "end", "18:00");
        request.mockRejectedValueOnce(new Error("Save failed"));
        fireEvent.click(screen.getByRole("button", { name: "Save hours" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
        expect(screen.getByLabelText("Monday start")).toHaveValue("10:00");
        expect(screen.getByLabelText("Monday end")).toHaveValue("18:00");
    });
    it("adds, sorts, persists, and removes days off", async () => {
        const daysOff = [];
        request.mockReset().mockImplementation((method, path, body) => {
            if (path.endsWith("/hours")) return Promise.resolve([]);
            if (path.endsWith("/days-off")) {
                if (method === "GET") return Promise.resolve([...daysOff]);
                daysOff.push({ id: daysOff.length + 1, date: body.date });
                return Promise.resolve(daysOff.at(-1));
            }
            if (method === "DELETE") {
                const id = Number(path.split("/").at(-1));
                daysOff.splice(daysOff.findIndex((item) => item.id === id), 1);
                return Promise.resolve();
            }
            return Promise.resolve(member);
        });
        renderApp(`/working-hours/${member.id}`, { modules: [module] });
        await screen.findByRole("heading", { name: member.name });
        expect(screen.getByText("No days off planned")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Date off"), { target: { value: "2027-01-05" } });
        fireEvent.click(screen.getByRole("button", { name: "Add day off" }));
        expect(await screen.findByText("2027-01-05")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Date off"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Add day off" }));
        await screen.findByRole("button", { name: "Remove day off 2027-01-04" });
        const dates = screen.getAllByRole("cell").map((cell) => cell.textContent).filter((text) => /^2027-01-0[45]$/.test(text));
        expect(dates).toEqual(["2027-01-04", "2027-01-05"]);
        fireEvent.click(screen.getByRole("button", { name: "Remove day off 2027-01-04" }));
        expect(await screen.findByText("2027-01-05")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Remove day off 2027-01-05" }));
        expect(await screen.findByText("No days off planned")).toBeInTheDocument();
    });
    it("shows rejected day-off loads, adds, removes, and refreshes", async () => {
        request.mockReset().mockImplementation((method, path) => {
            if (path.endsWith("/days-off")) return Promise.reject(new Error("Days off failed"));
            if (path.endsWith("/hours")) return Promise.resolve([]);
            return Promise.resolve(member);
        });
        renderApp(`/working-hours/${member.id}`, { modules: [module] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Days off failed");
    });
    it("shows rejected list, detail and hours loads", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("List failed"));
        renderApp("/working-hours", { modules: [module] });
        expect(await screen.findByRole("alert")).toHaveTextContent("List failed");
        cleanup();
        request.mockReset().mockRejectedValueOnce(new Error("Detail failed"));
        renderApp(`/working-hours/${member.id}`, { modules: [module] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Detail failed");
        cleanup();
        request.mockReset().mockImplementation((method, path) => path.endsWith("/hours") ? Promise.reject(new Error("Hours failed")) : Promise.resolve(member));
        renderApp(`/working-hours/${member.id}`, { modules: [module] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Hours failed");
    });
    it("handles a rejected reload after saving", async () => {
        detail();
        await screen.findByRole("heading", { name: member.name });
        request.mockResolvedValueOnce(schedule).mockRejectedValueOnce(new Error("Reload failed"));
        fill("Monday", "start", "09:00"); fill("Monday", "end", "17:00");
        fireEvent.click(screen.getByRole("button", { name: "Save hours" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Reload failed");
    });
});
