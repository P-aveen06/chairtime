import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { appName } from "../src/app-info.js";

describe("main", () => {
    it("mounts the app into the page root", async () => {
        document.body.innerHTML = '<div id="root"></div>';
        window.history.replaceState(null, "", "/");

        await import("../src/main.jsx");

        expect(await screen.findByRole("heading", { level: 1, name: appName })).toBeInTheDocument();
    });
});
