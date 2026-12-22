import { deferred } from "./support.jsx";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useLoad } from "../src/hooks/use-load.js";

function Probe({ id, load }) {
    const { data, error, loading, reload } = useLoad(() => load(id), [id]);
    return (
        <div>
            <p>{loading ? "Loading" : "Loaded"}</p>
            <p>{data === undefined ? "No data" : `Data ${data}`}</p>
            <p>{error ? `Error ${error.message}` : "No error"}</p>
            <button type="button" onClick={reload}>
                Reload
            </button>
        </div>
    );
}

function renderThenUnmount(reply) {
    const { unmount } = render(<Probe id={1} load={() => reply.promise} />);
    unmount();
}

function FormProbe({ load }) {
    const { loading, reload } = useLoad(load, []);
    return (
        <div>
            {loading ? <p>Loading</p> : <input aria-label="Draft" />}
            <button type="button" onClick={reload}>
                Reload
            </button>
        </div>
    );
}

describe("useLoad", () => {
    it("shows loading and then the loaded data", async () => {
        const load = vi.fn(async (id) => `item ${id}`);
        render(<Probe id={1} load={load} />);

        expect(screen.getByText("Loading")).toBeInTheDocument();
        expect(await screen.findByText("Data item 1")).toBeInTheDocument();
        expect(screen.getByText("Loaded")).toBeInTheDocument();
        expect(screen.getByText("No error")).toBeInTheDocument();
    });

    it("reports the error when loading fails", async () => {
        render(
            <Probe
                id={1}
                load={async () => {
                    throw new Error("boom");
                }}
            />,
        );

        expect(await screen.findByText("Error boom")).toBeInTheDocument();
        expect(screen.getByText("No data")).toBeInTheDocument();
    });

    it("loads again when reload is called", async () => {
        const load = vi.fn().mockResolvedValueOnce("first").mockResolvedValueOnce("second");
        render(<Probe id={1} load={load} />);
        await screen.findByText("Data first");

        fireEvent.click(screen.getByRole("button", { name: "Reload" }));

        expect(await screen.findByText("Data second")).toBeInTheDocument();
        expect(load).toHaveBeenCalledTimes(2);
    });

    it("loads again when its dependencies change", async () => {
        const load = vi.fn(async (id) => `item ${id}`);
        const { rerender } = render(<Probe id={1} load={load} />);
        await screen.findByText("Data item 1");

        rerender(<Probe id={2} load={load} />);

        expect(await screen.findByText("Data item 2")).toBeInTheDocument();
    });

    it("ignores a late reply from an earlier load", async () => {
        const replies = { 1: deferred(), 2: deferred() };
        const load = (id) => replies[id].promise;
        const { rerender } = render(<Probe id={1} load={load} />);

        rerender(<Probe id={2} load={load} />);
        await act(async () => replies[2].resolve("newest"));
        expect(await screen.findByText("Data newest")).toBeInTheDocument();

        await act(async () => replies[1].resolve("stale"));
        expect(screen.getByText("Data newest")).toBeInTheDocument();
        expect(screen.queryByText("Data stale")).not.toBeInTheDocument();
    });

    it("ignores a reply that arrives after the component is gone", async () => {
        const reply = deferred();
        renderThenUnmount(reply);

        await act(async () => reply.resolve("late"));

        expect(screen.queryByText("Data late")).not.toBeInTheDocument();
    });

    it("ignores an error that arrives after the component is gone", async () => {
        const reply = deferred();
        renderThenUnmount(reply);

        await act(async () => reply.reject(new Error("late failure")));

        await waitFor(() => expect(screen.queryByText("Error late failure")).not.toBeInTheDocument());
    });

    it("keeps the previous data on screen and not loading while a reload is in flight", async () => {
        const reply = deferred();
        const load = vi.fn().mockResolvedValueOnce("first").mockReturnValueOnce(reply.promise);
        render(<Probe id={1} load={load} />);
        await screen.findByText("Data first");

        fireEvent.click(screen.getByRole("button", { name: "Reload" }));

        expect(screen.getByText("Data first")).toBeInTheDocument();
        expect(screen.getByText("Loaded")).toBeInTheDocument();

        await act(async () => reply.resolve("second"));
        expect(await screen.findByText("Data second")).toBeInTheDocument();
    });

    it("keeps the previous data and reports the error when a reload fails", async () => {
        const load = vi.fn().mockResolvedValueOnce("first").mockRejectedValueOnce(new Error("boom"));
        render(<Probe id={1} load={load} />);
        await screen.findByText("Data first");

        fireEvent.click(screen.getByRole("button", { name: "Reload" }));

        expect(await screen.findByText("Error boom")).toBeInTheDocument();
        expect(screen.getByText("Data first")).toBeInTheDocument();
        expect(screen.getByText("Loaded")).toBeInTheDocument();
    });

    it("clears the error after a later reload succeeds", async () => {
        const load = vi
            .fn()
            .mockResolvedValueOnce("first")
            .mockRejectedValueOnce(new Error("boom"))
            .mockResolvedValueOnce("second");
        render(<Probe id={1} load={load} />);
        await screen.findByText("Data first");
        fireEvent.click(screen.getByRole("button", { name: "Reload" }));
        await screen.findByText("Error boom");

        fireEvent.click(screen.getByRole("button", { name: "Reload" }));

        expect(await screen.findByText("Data second")).toBeInTheDocument();
        expect(screen.getByText("No error")).toBeInTheDocument();
    });

    it("shows loading again when a reload starts and there is no data yet", async () => {
        const reply = deferred();
        const load = vi.fn().mockRejectedValueOnce(new Error("boom")).mockReturnValueOnce(reply.promise);
        render(<Probe id={1} load={load} />);
        await screen.findByText("Error boom");
        expect(screen.queryByText("Loading")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Reload" }));

        expect(screen.getByText("Loading")).toBeInTheDocument();
        await act(async () => reply.resolve("item 1"));
        expect(await screen.findByText("Data item 1")).toBeInTheDocument();
        expect(screen.getByText("No error")).toBeInTheDocument();
    });

    it("ignores a late reply from an earlier reload", async () => {
        const replies = [deferred(), deferred()];
        const load = vi
            .fn()
            .mockResolvedValueOnce("first")
            .mockReturnValueOnce(replies[0].promise)
            .mockReturnValueOnce(replies[1].promise);
        render(<Probe id={1} load={load} />);
        await screen.findByText("Data first");

        fireEvent.click(screen.getByRole("button", { name: "Reload" }));
        fireEvent.click(screen.getByRole("button", { name: "Reload" }));
        await act(async () => replies[1].resolve("newest"));
        expect(await screen.findByText("Data newest")).toBeInTheDocument();

        await act(async () => replies[0].resolve("stale"));
        expect(screen.getByText("Data newest")).toBeInTheDocument();
        expect(screen.queryByText("Data stale")).not.toBeInTheDocument();
    });

    it("drops the old data at once when its dependencies change", async () => {
        const reply = deferred();
        const load = vi.fn((id) => (id === 1 ? Promise.resolve("item 1") : reply.promise));
        const { rerender } = render(<Probe id={1} load={load} />);
        await screen.findByText("Data item 1");

        rerender(<Probe id={2} load={load} />);

        expect(screen.queryByText("Data item 1")).not.toBeInTheDocument();
        expect(screen.getByText("No data")).toBeInTheDocument();
        expect(screen.getByText("Loading")).toBeInTheDocument();

        await act(async () => reply.resolve("item 2"));
        expect(await screen.findByText("Data item 2")).toBeInTheDocument();
    });

    it("drops an error from the old dependencies at once", async () => {
        const reply = deferred();
        const load = vi.fn((id) => (id === 1 ? Promise.reject(new Error("boom")) : reply.promise));
        const { rerender } = render(<Probe id={1} load={load} />);
        await screen.findByText("Error boom");

        rerender(<Probe id={2} load={load} />);

        expect(screen.getByText("No error")).toBeInTheDocument();
        expect(screen.queryByText("Error boom")).not.toBeInTheDocument();
    });

    it("does not bring back old data when the dependencies change back before the first reply", async () => {
        const replies = [deferred(), deferred()];
        const load = vi
            .fn()
            .mockResolvedValueOnce("item 1")
            .mockReturnValueOnce(replies[0].promise)
            .mockReturnValueOnce(replies[1].promise);
        const { rerender } = render(<Probe id={1} load={load} />);
        await screen.findByText("Data item 1");

        rerender(<Probe id={2} load={load} />);
        rerender(<Probe id={1} load={load} />);

        expect(screen.queryByText("Data item 1")).not.toBeInTheDocument();
        expect(screen.getByText("Loading")).toBeInTheDocument();

        await act(async () => replies[0].resolve("item 2"));
        expect(screen.queryByText("Data item 2")).not.toBeInTheDocument();
        expect(screen.getByText("No data")).toBeInTheDocument();

        await act(async () => replies[1].resolve("item 1 again"));
        expect(await screen.findByText("Data item 1 again")).toBeInTheDocument();
    });

    it("keeps a form mounted with what was typed while a reload is in flight", async () => {
        const reply = deferred();
        const load = vi.fn().mockResolvedValueOnce("first").mockReturnValueOnce(reply.promise);
        render(<FormProbe load={load} />);
        const draft = await screen.findByRole("textbox", { name: "Draft" });
        fireEvent.change(draft, { target: { value: "half typed" } });

        fireEvent.click(screen.getByRole("button", { name: "Reload" }));

        expect(screen.getByRole("textbox", { name: "Draft" })).toBe(draft);
        expect(draft).toHaveValue("half typed");

        await act(async () => reply.resolve("second"));
        expect(screen.getByRole("textbox", { name: "Draft" })).toBe(draft);
        expect(draft).toHaveValue("half typed");
    });
});
