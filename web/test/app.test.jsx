import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { appName, tagline } from "../src/app-info.js";
import { renderApp } from "./support.jsx";

const products = {
    menu: { label: "Products", to: "/products", order: 2 },
    routes: [{ path: "/products", element: <h2>Product list</h2> }],
};

const notes = {
    menu: { label: "Notes", to: "/notes", order: 3 },
    routes: [{ path: "/notes", element: <h2>Note list</h2> }],
};

const alpha = {
    menu: { label: "Alpha", to: "/alpha" },
    routes: [{ path: "/alpha", element: <h2>Alpha page</h2> }],
};

const hiddenFromMenu = {
    routes: [{ path: "/quiet", element: <h2>Quiet page</h2> }],
};

describe("App home page", () => {
    it("shows the app name, its tagline and the page title", () => {
        renderApp("/");

        expect(screen.getByRole("heading", { level: 1, name: appName })).toBeInTheDocument();
        expect(screen.getByText(tagline)).toBeInTheDocument();
        expect(document.title).toBe(appName);
    });

    it("says there are no pages when no modules are given", () => {
        renderApp("/", { modules: [] });

        expect(screen.getByText("No pages yet")).toBeInTheDocument();
    });

    it("asks the visitor to choose a page from the menu when there are pages", () => {
        renderApp("/", { modules: [products] });

        expect(screen.getByText("Choose a page from the menu")).toBeInTheDocument();
        expect(screen.queryByText("No pages yet")).not.toBeInTheDocument();
    });

    it("shows each menu label as a link exactly once on the home page", () => {
        renderApp("/", { modules: [notes, alpha, products, hiddenFromMenu] });

        for (const label of ["Alpha", "Notes", "Products"]) {
            const links = screen.getAllByRole("link", {
                name: (name) => name.toLowerCase().includes(label.toLowerCase()),
            });
            expect(links).toHaveLength(1);
        }
    });

    it("opens a page from its menu link on the home page", () => {
        renderApp("/", { modules: [products] });

        fireEvent.click(screen.getByRole("link", { name: "Products" }));

        expect(screen.getByRole("heading", { level: 2, name: "Product list" })).toBeInTheDocument();
    });
});

describe("App navigation and pages", () => {
    it("lists the menu entries in the header navigation", () => {
        renderApp("/", { modules: [products, notes] });

        const navigation = screen.getByRole("navigation", { name: "Main" });
        expect(within(navigation).getByRole("link", { name: "Products" })).toHaveAttribute("href", "/products");
        expect(within(navigation).getByRole("link", { name: "Notes" })).toHaveAttribute("href", "/notes");
    });

    it("shows a module page at its path and marks its menu entry as current", () => {
        renderApp("/notes", { modules: [products, notes] });

        expect(screen.getByRole("heading", { level: 2, name: "Note list" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Notes" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("link", { name: "Products" })).not.toHaveAttribute("aria-current");
    });

    it("serves a page that has no menu entry", () => {
        renderApp("/quiet", { modules: [hiddenFromMenu] });

        expect(screen.getByRole("heading", { level: 2, name: "Quiet page" })).toBeInTheDocument();
        expect(screen.queryByRole("navigation", { name: "Main" })).toBeEmptyDOMElement();
    });

    it("says the page is not found for an unknown path and links back home", () => {
        renderApp("/nowhere", { modules: [products] });

        expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("link", { name: "Back to home" }));

        expect(screen.getByRole("heading", { level: 1, name: appName })).toBeInTheDocument();
    });
});
