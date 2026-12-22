import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ChoiceField from "../src/components/ChoiceField.jsx";
import Field from "../src/components/Field.jsx";
import CheckboxField from "../src/components/CheckboxField.jsx";

describe("Field", () => {
    it("ties the label to the input", () => {
        render(<Field label="Product name" name="name" value="" onChange={() => {}} />);

        expect(screen.getByLabelText("Product name")).toHaveAttribute("name", "name");
    });

    it("shows an empty box when no value is given", () => {
        render(<Field label="Note" name="note" onChange={() => {}} />);

        expect(screen.getByLabelText("Note")).toHaveValue("");
    });

    it("reports each change as the new value", () => {
        const onChange = vi.fn();
        render(<Field label="Name" name="name" value="Blue" onChange={onChange} />);

        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Blue mug" } });

        expect(onChange).toHaveBeenCalledWith("Blue mug");
    });

    it("uses the type and input mode it is given", () => {
        render(<Field label="Email" name="email" type="email" inputMode="email" value="" onChange={() => {}} />);

        const input = screen.getByLabelText("Email");
        expect(input).toHaveAttribute("type", "email");
        expect(input).toHaveAttribute("inputmode", "email");
    });

    it("offers suggestions through a datalist", () => {
        render(<Field label="Product" name="product" value="" onChange={() => {}} suggestions={["Blue mug", "Desk lamp"]} />);

        const input = screen.getByLabelText("Product");
        const list = document.getElementById(input.getAttribute("list"));
        expect(list.tagName).toBe("DATALIST");
        expect([...list.options].map((option) => option.value)).toEqual(["Blue mug", "Desk lamp"]);
    });

    it("marks a required field without changing its label", () => {
        render(<Field label="Name" name="name" value="" onChange={() => {}} required />);

        const input = screen.getByRole("textbox", { name: "Name" });
        expect(input).toBeRequired();
        expect(input).toHaveAccessibleDescription("Required");
    });

    it("has no list or description when it is optional with no suggestions", () => {
        render(<Field label="Note" name="note" value="" onChange={() => {}} />);

        const input = screen.getByLabelText("Note");
        expect(input).not.toHaveAttribute("list");
        expect(input).not.toHaveAttribute("aria-describedby");
        expect(screen.queryByText("Required")).not.toBeInTheDocument();
    });
});

describe("ChoiceField", () => {
    const choices = [
        { value: "low", label: "Low" },
        { value: "normal", label: "Normal" },
    ];

    it("shows one radio button per choice inside a labelled group", () => {
        render(<ChoiceField label="Priority" name="priority" choices={choices} value="normal" onChange={() => {}} />);

        expect(screen.getByRole("group", { name: "Priority" })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Low" })).not.toBeChecked();
        expect(screen.getByRole("radio", { name: "Normal" })).toBeChecked();
    });

    it("reports the value of the radio button chosen", () => {
        const onChange = vi.fn();
        render(<ChoiceField label="Priority" name="priority" choices={choices} value="normal" onChange={onChange} />);

        fireEvent.click(screen.getByRole("radio", { name: "Low" }));

        expect(onChange).toHaveBeenCalledWith("low");
    });
});

describe("CheckboxField", () => {
    it("reports whether the box is ticked", () => {
        const onChange = vi.fn();
        render(<CheckboxField label="Send copy" name="copy" value={false} onChange={onChange} />);

        const box = screen.getByRole("checkbox", { name: "Send copy" });
        expect(box).not.toBeChecked();
        fireEvent.click(box);

        expect(onChange).toHaveBeenCalledWith(true);
    });
});
