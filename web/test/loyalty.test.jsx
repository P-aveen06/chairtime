import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import loyaltyModule from "../src/modules/loyalty/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);

function setup(cards = []) {
    request.mockReset().mockImplementation(() => Promise.resolve(cards));
    renderApp("/loyalty", { modules: [loyaltyModule] });
}

const card = { id: 1, holder: "Meera Iyer", stamps: 0, freeVisits: 0 };

describe("Loyalty module", () => {
    it("registers its menu and route", () => {
        expect(loyaltyModule.menu).toEqual({ label: "Loyalty", to: "/loyalty", order: 100 });
        expect(loyaltyModule.routes.map((route) => route.path)).toEqual(["/loyalty"]);
    });

    it("shows the empty page from the menu", async () => {
        setup();
        fireEvent.click(screen.getByRole("link", { name: "Loyalty" }));
        expect(await screen.findByText("No loyalty cards yet")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Loyalty" })).toBeInTheDocument();
    });

    it("adds cards and reloads the stamp count", async () => {
        setup();
        await screen.findByText("No loyalty cards yet");
        request.mockResolvedValueOnce(card).mockResolvedValueOnce([card]);
        fireEvent.change(screen.getByLabelText("Card holder"), { target: { value: "Meera Iyer" } });
        fireEvent.click(screen.getByRole("button", { name: "Add card" }));
        expect(await screen.findByText("0 of 10 stamps")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/loyalty-cards", { holder: "Meera Iyer" });
    });

    it("stamps with the selected date, accepts another date, and surfaces duplicates", async () => {
        setup([card]);
        await screen.findByText("0 of 10 stamps");
        fireEvent.change(screen.getByLabelText("Stamp date"), { target: { value: "2028-05-14" } });
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([{ ...card, stamps: 1 }]);
        fireEvent.click(screen.getByRole("button", { name: "Stamp Meera Iyer" }));
        expect(await screen.findByText("1 of 10 stamps")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/loyalty-cards/1/stamps", { date: "2028-05-14" });
        request.mockRejectedValueOnce(new Error("Already stamped on this date"));
        fireEvent.click(screen.getByRole("button", { name: "Stamp Meera Iyer" }));
        expect(await screen.findByText("Already stamped on this date")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Stamp date"), { target: { value: "2028-05-15" } });
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([{ ...card, stamps: 2 }]);
        fireEvent.click(screen.getByRole("button", { name: "Stamp Meera Iyer" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/loyalty-cards/1/stamps", { date: "2028-05-15" }));
    });

    it("shows free visit only at ten stamps and redeems ten using the selected date", async () => {
        setup([{ ...card, id: 1 }, { ...card, id: 2, holder: "Ari", stamps: 10 }]);
        await screen.findByText("10 of 10 stamps");
        expect(screen.getAllByText("Free visit ready")).toHaveLength(1);
        expect(screen.queryByRole("button", { name: "Use free visit Meera Iyer" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Use free visit Ari" })).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Stamp date"), { target: { value: "2028-06-02" } });
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([{ ...card, stamps: 0 }, { ...card, id: 2, holder: "Ari", stamps: 0 }]);
        fireEvent.click(screen.getByRole("button", { name: "Use free visit Ari" }));
        expect(await screen.findByText("0 of 10 stamps")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/loyalty-cards/2/free-visits", { date: "2028-06-02" });
    });

    it("shows rejected list and action errors while retaining the add form values", async () => {
        request.mockReset().mockRejectedValue(new Error("List failed"));
        renderApp("/loyalty", { modules: [loyaltyModule] });
        expect(await screen.findByText("List failed")).toBeInTheDocument();
        cleanup();
        setup();
        await screen.findByText("No loyalty cards yet");
        fireEvent.change(screen.getByLabelText("Card holder"), { target: { value: "Meera Iyer" } });
        request.mockRejectedValueOnce(new Error("Card already exists"));
        fireEvent.click(screen.getByRole("button", { name: "Add card" }));
        expect(await screen.findByText("Card already exists")).toBeInTheDocument();
        expect(screen.getByLabelText("Card holder")).toHaveValue("Meera Iyer");
        setup([card]);
        await screen.findByText("0 of 10 stamps");
        request.mockRejectedValueOnce(new Error("Stamp failed"));
        fireEvent.click(screen.getByRole("button", { name: "Stamp Meera Iyer" }));
        expect(await screen.findByText("Stamp failed")).toBeInTheDocument();
        setup([{ ...card, stamps: 10 }]);
        await screen.findByText("10 of 10 stamps");
        request.mockRejectedValueOnce(new Error("Redeem failed"));
        fireEvent.click(screen.getByRole("button", { name: "Use free visit Meera Iyer" }));
        expect(await screen.findByText("Redeem failed")).toBeInTheDocument();
    });
});
