import { describe, expect, it } from "vitest";
import { centsToText, textToCents } from "../src/format.js";

describe("centsToText", () => {
    it("shows whole cents as pounds and pence with two decimals", () => {
        expect(centsToText(1250)).toBe("12.50");
        expect(centsToText(5)).toBe("0.05");
        expect(centsToText(0)).toBe("0.00");
        expect(centsToText(100000)).toBe("1000.00");
    });

    it("shows a negative amount with a leading minus sign", () => {
        expect(centsToText(-1250)).toBe("-12.50");
    });
});

describe("textToCents", () => {
    it("reads money text into whole cents without floating point error", () => {
        expect(textToCents("12.5")).toBe(1250);
        expect(textToCents("12.50")).toBe(1250);
        expect(textToCents("12")).toBe(1200);
        expect(textToCents("12.")).toBe(1200);
        expect(textToCents("0.05")).toBe(5);
        expect(textToCents(" 3 ")).toBe(300);
        expect(textToCents("0.1") + textToCents("0.2")).toBe(30);
    });

    it("reads a leading minus sign", () => {
        expect(textToCents("-1.5")).toBe(-150);
    });

    it("gives NaN for text that is not money", () => {
        for (const text of ["abc", "", ".", "12.345", "1,50", "1.2.3", "-", undefined]) {
            expect(textToCents(text)).toBeNaN();
        }
    });

    it("gives NaN for an amount too large to hold exactly", () => {
        expect(textToCents("99999999999999999999")).toBeNaN();
    });

    it("round trips with centsToText", () => {
        expect(textToCents(centsToText(1999))).toBe(1999);
    });
});
