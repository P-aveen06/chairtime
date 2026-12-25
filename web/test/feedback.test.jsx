import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import feedbackModule from "../src/modules/feedback/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

afterEach(cleanup);

function setup(list = [], summary = { count: list.length, average: list.length ? 5 : null, scores: [5, 4, 3, 2, 1].map((score) => ({ score, count: list.filter((item) => item.score === score).length })) }) {
    request.mockReset().mockImplementation((_method, path) => Promise.resolve(path === "/feedback/summary" ? summary : list));
    renderApp("/feedback", { modules: [feedbackModule] });
}

const first = { id: 1, date: "2027-01-04", comment: "Lovely cut", score: 5 };
const second = { id: 2, date: "2027-02-02", comment: "Second visit", score: 4 };

 describe("Feedback module", () => {
    it("registers the route and order-70 menu entry", () => {
        expect(feedbackModule.menu).toEqual({ label: "Feedback", to: "/feedback", order: 70 });
        expect(feedbackModule.routes.map((route) => route.path)).toEqual(["/feedback"]);
        expect(feedbackModule.routes[0].element.type).toBeTruthy();
    });

    it("opens Feedback from the home-page menu and shows the empty page", async () => {
        request.mockReset().mockImplementation((_method, path) => Promise.resolve(path === "/feedback/summary" ? { count: 0, average: null, scores: [] } : []));
        renderApp("/", { modules: [feedbackModule] });

        fireEvent.click(screen.getByRole("link", { name: "Feedback" }));

        expect(await screen.findByText("No feedback yet")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Feedback" })).toBeInTheDocument();
    });

    it("shows average, answer count, and descending score counts", async () => {
        setup([first, second], { count: 3, average: 4.3, scores: [{ score: 5, count: 1 }, { score: 4, count: 2 }, { score: 3, count: 0 }, { score: 2, count: 0 }, { score: 1, count: 0 }] });
        expect(await screen.findByText("Average: 4.3 out of 5")).toBeInTheDocument();
        expect(screen.getByText("3 answers")).toBeInTheDocument();
        const chart = screen.getByRole("list", { name: "Feedback scores" });
        expect([...chart.querySelectorAll("li")].map((item) => item.textContent)).toEqual(["5 stars1", "4 stars2", "3 stars0", "2 stars0", "1 star0"]);
    });

    it("uses singular answer and omits the average for an empty summary", async () => {
        setup([first], { count: 1, average: 5, scores: [{ score: 5, count: 1 }, { score: 4, count: 0 }, { score: 3, count: 0 }, { score: 2, count: 0 }, { score: 1, count: 0 }] });
        expect(await screen.findByText("1 answer")).toBeInTheDocument();
        cleanup();
        setup([], { count: 0, average: null, scores: [] });
        expect(await screen.findByText("No feedback yet")).toBeInTheDocument();
        expect(screen.queryByText(/Average:/)).not.toBeInTheDocument();
    });

    it("shows empty list, form controls, and supports selecting a rating", async () => {
        setup();
        expect(await screen.findByText("No feedback yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Visit date")).toBeInTheDocument();
        expect(screen.getByLabelText("Comment")).toBeInTheDocument();
        for (const label of ["1 star", "2 stars", "3 stars", "4 stars", "5 stars"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByLabelText("5 stars")).toBeChecked();
        fireEvent.click(screen.getByLabelText("3 stars"));
        expect(screen.getByLabelText("3 stars")).toBeChecked();
        expect(screen.getByRole("button", { name: "Save feedback" })).toBeInTheDocument();
    });

    it("saves and reloads feedback and its summary in the shared table", async () => {
        setup();
        await screen.findByText("No feedback yet");
        request.mockResolvedValueOnce(first).mockResolvedValueOnce([first]).mockResolvedValueOnce({ count: 1, average: 5, scores: [{ score: 5, count: 1 }, { score: 4, count: 0 }, { score: 3, count: 0 }, { score: 2, count: 0 }, { score: 1, count: 0 }] });
        fireEvent.change(screen.getByLabelText("Visit date"), { target: { value: first.date } });
        fireEvent.change(screen.getByLabelText("Comment"), { target: { value: first.comment } });
        fireEvent.click(screen.getByRole("button", { name: "Save feedback" }));
        expect(await screen.findByText(first.comment)).toBeInTheDocument();
        expect(screen.getByText(first.date)).toBeInTheDocument();
        expect(screen.getByText("5 out of 5")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/feedback", { date: first.date, comment: first.comment, score: 5 });
        expect(request).toHaveBeenCalledWith("GET", "/feedback");
        expect(request).toHaveBeenCalledWith("GET", "/feedback/summary");
        expect(await screen.findByText("1 answer")).toBeInTheDocument();
        expect(screen.getByText("Average: 5 out of 5")).toBeInTheDocument();
    });

    it("accepts a 500-character comment and retains values on 501-character validation failure", async () => {
        setup();
        await screen.findByText("No feedback yet");
        request.mockResolvedValueOnce({ ...first, comment: "a".repeat(500) }).mockResolvedValueOnce([]);
        fireEvent.change(screen.getByLabelText("Visit date"), { target: { value: first.date } });
        fireEvent.change(screen.getByLabelText("Comment"), { target: { value: "a".repeat(500) } });
        fireEvent.click(screen.getByRole("button", { name: "Save feedback" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/feedback", { date: first.date, comment: "a".repeat(500), score: 5 }));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(5));
        request.mockRejectedValueOnce(new Error("comment must be at most 500 characters"));
        const comment = "a".repeat(501);
        fireEvent.change(screen.getByLabelText("Comment"), { target: { value: comment } });
        fireEvent.click(screen.getByRole("button", { name: "Save feedback" }));
        expect(await screen.findByText("comment must be at most 500 characters")).toBeInTheDocument();
        expect(screen.getByLabelText("Visit date")).toHaveValue(first.date);
        expect(screen.getByLabelText("Comment")).toHaveValue(comment);
    });

    it("deletes only the selected item's ID and retains it on a rejected delete", async () => {
        setup([first, second]);
        await screen.findByText(first.comment);
        expect(screen.getByRole("button", { name: "Delete feedback 1" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Delete feedback 2" })).toBeInTheDocument();
        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([second]).mockResolvedValueOnce({ count: 1, average: 4, scores: [{ score: 5, count: 0 }, { score: 4, count: 1 }, { score: 3, count: 0 }, { score: 2, count: 0 }, { score: 1, count: 0 }] });
        fireEvent.click(screen.getByRole("button", { name: "Delete feedback 1" }));
        await waitFor(() => expect(screen.queryByText(first.comment)).not.toBeInTheDocument());
        expect(screen.getByText(second.comment)).toBeInTheDocument();
        expect(await screen.findByText("Average: 4 out of 5")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("DELETE", "/feedback/1");
        request.mockRejectedValueOnce(new Error("Delete failed"));
        fireEvent.click(screen.getByRole("button", { name: "Delete feedback 2" }));
        expect(await screen.findByText("Delete failed")).toBeInTheDocument();
        expect(screen.getByText(second.comment)).toBeInTheDocument();
    });

    it("shows rejected list and save errors while preserving entered values", async () => {
        request.mockReset().mockImplementation((_method, path) => Promise.reject(new Error(path === "/feedback" ? "List failed" : "Summary failed")));
        renderApp("/feedback", { modules: [feedbackModule] });
        expect(await screen.findByText("List failed")).toBeInTheDocument();
        expect(await screen.findByText("Summary failed")).toBeInTheDocument();
        cleanup();
        setup();
        await screen.findByText("No feedback yet");
        request.mockRejectedValueOnce(new Error("Save failed"));
        fireEvent.change(screen.getByLabelText("Visit date"), { target: { value: first.date } });
        fireEvent.change(screen.getByLabelText("Comment"), { target: { value: first.comment } });
        fireEvent.click(screen.getByRole("button", { name: "Save feedback" }));
        expect(await screen.findByText("Save failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Visit date")).toHaveValue(first.date);
        expect(screen.getByLabelText("Comment")).toHaveValue(first.comment);
    });
});
