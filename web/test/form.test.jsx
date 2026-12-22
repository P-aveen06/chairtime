import { deferred } from "./support.jsx";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Field from "../src/components/Field.jsx";
import Form from "../src/components/Form.jsx";

function productForm(props = {}) {
    return (
        <Form initialValues={{ name: "", sku: "" }} submitLabel="Add product" onSubmit={vi.fn()} {...props}>
            <Field label="Name" name="name" />
            <Field label="SKU" name="sku" required />
        </Form>
    );
}

function typeIn(label, value) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function addProduct() {
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
}

describe("Form", () => {
    it("sends what was typed to onSubmit and clears the boxes after success", async () => {
        const onSubmit = vi.fn(async () => {});
        render(productForm({ onSubmit }));

        typeIn("Name", "Blue mug");
        typeIn("SKU", "MUG-1");
        addProduct();

        await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue(""));
        expect(onSubmit).toHaveBeenCalledWith({ name: "Blue mug", sku: "MUG-1" });
        expect(screen.getByLabelText("SKU")).toHaveValue("");
    });

    it("shows the error message and keeps what was typed", async () => {
        const onSubmit = vi.fn(async () => {
            throw new Error("SKU already in use");
        });
        render(productForm({ onSubmit }));

        typeIn("Name", "Blue mug");
        addProduct();

        expect(await screen.findByRole("alert")).toHaveTextContent("SKU already in use");
        expect(screen.getByLabelText("Name")).toHaveValue("Blue mug");
    });

    it("lets the API refuse a required field instead of the browser", async () => {
        const onSubmit = vi.fn(async () => {});
        render(productForm({ onSubmit }));

        addProduct();

        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: "", sku: "" }));
    });

    it("disables the button while the submit is in progress", async () => {
        const reply = deferred();
        render(productForm({ onSubmit: () => reply.promise }));

        addProduct();
        expect(screen.getByRole("button", { name: "Add product" })).toBeDisabled();

        await act(async () => reply.resolve());
        expect(screen.getByRole("button", { name: "Add product" })).toBeEnabled();
    });

    it("shows a Cancel button only when onCancel is given", () => {
        const onCancel = vi.fn();
        const { unmount } = render(productForm());
        expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
        unmount();

        render(productForm({ onCancel }));
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("passes the current values to a render function", () => {
        render(
            <Form initialValues={{ kind: "in" }} submitLabel="Save" onSubmit={vi.fn()}>
                {(values) => <p>Currently {values.kind}</p>}
            </Form>,
        );

        expect(screen.getByText("Currently in")).toBeInTheDocument();
    });

    it("can start again from new values when it is given a new key", () => {
        const { rerender } = render(
            <Form key="first" initialValues={{ name: "Blue mug" }} submitLabel="Save" onSubmit={vi.fn()}>
                <Field label="Name" name="name" />
            </Form>,
        );
        typeIn("Name", "Edited");

        rerender(
            <Form key="second" initialValues={{ name: "Desk lamp" }} submitLabel="Save" onSubmit={vi.fn()}>
                <Field label="Name" name="name" />
            </Form>,
        );

        expect(screen.getByLabelText("Name")).toHaveValue("Desk lamp");
    });
});
