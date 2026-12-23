import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import SideMenu from "../src/components/SideMenu.jsx";
import { brandPicture, groupMenu, pictures } from "../src/menu-groups.js";

const entry = (to) => ({ to, label: to.slice(1) || "Today" });

describe("groupMenu", () => {
    it("preserves order, group placement, and uses More for unlisted pages", () => {
        const groups = groupMenu([entry("/custom-a"), entry("/services"), entry("/custom-b"), entry("/feedback")]);
        expect(groups.map((group) => group.title)).toEqual(["More", "Salon", "People"]);
        expect(groups.flatMap((group) => group.entries.map((item) => item.to))).toEqual(["/custom-a", "/custom-b", "/services", "/feedback"]);
        expect(groups[0].entries.map((item) => item.picture)).toEqual([pictures.dot, pictures.dot]);
    });

    it("keeps fixed entries in menu order with groups anchored at their first page", () => {
        const menu = [
            "/today", "/calendar", "/bookings", "/services", "/clients", "/week", "/waiting-list",
            "/payments", "/staff", "/reminders", "/reports",
        ].map(entry);
        const groups = groupMenu(menu);

        expect(groups.map((group) => group.title)).toEqual([null, "Appointments", "Salon", "People", "Money"]);
        expect(groups.flatMap((group) => group.entries.map((item) => item.to))).toEqual([
            "/today", "/calendar", "/bookings", "/week", "/waiting-list",
            "/services", "/staff", "/clients", "/reminders", "/payments", "/reports",
        ]);
    });

    it("anchors groups at their first menu entry while preserving each group's menu order", () => {
        const menu = [
            "/bookings", "/services", "/open-slots", "/clients", "/waiting-list", "/staff",
        ].map(entry);
        const groups = groupMenu(menu);

        expect(groups.map((group) => group.title)).toEqual(["Appointments", "Salon", "People"]);
        expect(groups.flatMap((group) => group.entries.map((item) => item.to))).toEqual([
            "/bookings", "/open-slots", "/waiting-list", "/services", "/staff", "/clients",
        ]);
    });

    it("returns no groups for an empty menu and omits absent mapped pages", () => {
        expect(groupMenu([])).toEqual([]);
        expect(groupMenu([entry("/waiting-list")]).flatMap((group) => group.entries.map((item) => item.to))).toEqual(["/waiting-list"]);
    });
});

describe("SideMenu", () => {
    it("renders groups, p titles, brand and specified page pictures", () => {
        const { container } = render(createElement(MemoryRouter, null, createElement(SideMenu, { menu: [entry("/waiting-list"), entry("/services")] })));
        const nav = screen.getByRole("navigation", { name: "Main" });
        expect(within(nav).getByText("Appointments").tagName).toBe("P");
        expect(within(nav).getByText("Salon").tagName).toBe("P");
        expect(within(nav).queryByRole("heading")).not.toBeInTheDocument();
        expect(within(nav).queryByRole("link", { name: "Appointments" })).not.toBeInTheDocument();
        expect(container.querySelectorAll(".menu-group")).toHaveLength(2);
        const svgs = [...container.querySelectorAll("svg")];
        expect(svgs.map((svg) => svg.querySelector("path").getAttribute("d"))).toEqual([brandPicture, pictures.list, pictures.scissors]);
        expect(svgs.every((svg) => svg.getAttribute("viewBox") === "0 0 24 24" && svg.getAttribute("aria-hidden") === "true")).toBe(true);
    });

    it("renders an empty nav when there are no pages", () => {
        render(createElement(MemoryRouter, null, createElement(SideMenu, { menu: [] })));
        expect(screen.getByRole("navigation", { name: "Main" })).toBeEmptyDOMElement();
    });
});
