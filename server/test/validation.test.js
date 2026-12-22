import assert from "node:assert/strict";
import test from "node:test";
import { badRequest, conflict, notFound } from "../src/shared/errors.js";
import {
    readChanges,
    readChoice,
    readDate,
    readEmail,
    readId,
    readText,
    readTime,
    readWholeNumber,
} from "../src/shared/validation.js";

test("error helpers carry the 4xx status and message", () => {
    assert.deepEqual({ ...badRequest("bad") }, { status: 400 });
    assert.equal(badRequest("bad").message, "bad");
    assert.equal(notFound("gone").status, 404);
    assert.equal(conflict("taken").status, 409);
});

test("readText returns the trimmed text", () => {
    assert.equal(readText({ name: "  Blue mug  " }, "name"), "Blue mug");
});

test("readText refuses a missing or blank value and names the field", () => {
    assert.throws(() => readText({}, "name"), { status: 400, message: "name is required" });
    assert.throws(() => readText({ name: "   " }, "name"), { status: 400, message: "name is required" });
    assert.throws(() => readText({ name: null }, "name"), { status: 400, message: "name is required" });
});

test("readText refuses a value that is not text", () => {
    assert.throws(() => readText({ name: 12 }, "name"), { status: 400, message: "name must be text" });
});

test("readText returns null for an optional value that is missing or blank", () => {
    assert.equal(readText({}, "note", { optional: true }), null);
    assert.equal(readText({ note: " " }, "note", { optional: true }), null);
});

test("readText treats a body that is not an object as empty", () => {
    assert.throws(() => readText(undefined, "name"), { message: "name is required" });
    assert.throws(() => readText(["Blue mug"], "name"), { message: "name is required" });
    assert.throws(() => readText("Blue mug", "name"), { message: "name is required" });
});

test("readWholeNumber accepts whole JSON numbers inside the range", () => {
    assert.equal(readWholeNumber({ priceCents: 1250 }, "priceCents", { min: 0 }), 1250);
    assert.equal(readWholeNumber({ weekday: 7 }, "weekday", { min: 1, max: 7 }), 7);
    assert.equal(readWholeNumber({ count: 0 }, "count"), 0);
});

test("readWholeNumber refuses numbers that are not whole JSON numbers", () => {
    assert.throws(() => readWholeNumber({ n: "12" }, "n"), { status: 400, message: "n must be a whole number" });
    assert.throws(() => readWholeNumber({ n: 1.5 }, "n"), { message: "n must be a whole number" });
    assert.throws(() => readWholeNumber({ n: Number.NaN }, "n"), { message: "n must be a whole number" });
});

test("readWholeNumber refuses values outside min and max", () => {
    assert.throws(() => readWholeNumber({ priceCents: -1 }, "priceCents", { min: 0 }), {
        message: "priceCents must be at least 0",
    });
    assert.throws(() => readWholeNumber({ weekday: 8 }, "weekday", { min: 1, max: 7 }), {
        message: "weekday must be at most 7",
    });
});

test("readWholeNumber requires a value unless optional", () => {
    assert.throws(() => readWholeNumber({}, "quantity"), { message: "quantity is required" });
    assert.equal(readWholeNumber({}, "quantity", { optional: true }), null);
});

test("readEmail accepts text on both sides of the @ and trims it", () => {
    assert.equal(readEmail({ email: " sales@example.com " }, "email"), "sales@example.com");
});

test("readEmail refuses a value without an @ that has text on both sides", () => {
    for (const email of ["sales", "@example.com", "sales@", "  @  ", "sales @ "]) {
        assert.throws(() => readEmail({ email }, "email"), {
            status: 400,
            message: "email must be an email address",
        });
    }
});

test("readEmail returns null for an optional blank value", () => {
    assert.equal(readEmail({}, "email", { optional: true }), null);
    assert.equal(readEmail({ email: "  " }, "email", { optional: true }), null);
});

test("readEmail requires a value unless optional", () => {
    assert.throws(() => readEmail({}, "email"), { message: "email is required" });
});

test("readChoice returns a listed value", () => {
    assert.equal(readChoice({ priority: "high" }, "priority", ["low", "normal", "high"]), "high");
});

test("readChoice uses the fallback when the value is missing", () => {
    assert.equal(readChoice({}, "priority", ["low", "normal"], { fallback: "normal" }), "normal");
    assert.equal(readChoice({ priority: null }, "priority", ["low"], { fallback: "low" }), "low");
});

test("readChoice refuses a missing value without a fallback", () => {
    assert.throws(() => readChoice({}, "priority", ["low"]), { message: "priority is required" });
});

test("readChoice refuses a value that is not listed", () => {
    assert.throws(() => readChoice({ priority: "urgent" }, "priority", ["low", "high"]), {
        status: 400,
        message: "priority must be one of low, high",
    });
});

test("readDate accepts real calendar dates", () => {
    assert.equal(readDate({ date: "2027-01-04" }, "date"), "2027-01-04");
    assert.equal(readDate({ date: "2028-02-29" }, "date"), "2028-02-29");
});

test("readDate refuses dates that do not exist or are not YYYY-MM-DD", () => {
    for (const date of ["2027-02-30", "2027-02-29", "2027-13-01", "2027-00-10", "27-01-04", "2027-1-4", "2027/01/04"]) {
        assert.throws(() => readDate({ date }, "date"), {
            status: 400,
            message: "date must be a real date like 2027-01-31",
        });
    }
});

test("readDate returns null for an optional missing value", () => {
    assert.equal(readDate({}, "date", { optional: true }), null);
});

test("readTime accepts 24 hour HH:MM times", () => {
    assert.equal(readTime({ start: "09:00" }, "start"), "09:00");
    assert.equal(readTime({ start: "23:59" }, "start"), "23:59");
});

test("readTime refuses times that are not real 24 hour times", () => {
    for (const start of ["24:00", "9:00", "12:60", "12-00", "noon"]) {
        assert.throws(() => readTime({ start }, "start"), {
            status: 400,
            message: "start must be a 24 hour time like 09:00",
        });
    }
});

test("readTime returns null for an optional blank value", () => {
    assert.equal(readTime({ start: "" }, "start", { optional: true }), null);
});

test("readId returns a positive whole number from a path", () => {
    assert.equal(readId({ id: "7" }, "id"), 7);
    assert.equal(readId({ id: "007" }, "id"), 7);
});

test("readId throws notFound for anything else", () => {
    for (const id of ["0", "-1", "1.5", "abc", "", "1e3", "99999999999999999999"]) {
        assert.throws(() => readId({ id }, "id"), { status: 404, message: "Not found" });
    }
    assert.throws(() => readId({}, "id"), { status: 404 });
});

const productReaders = {
    name: (body, field) => readText(body, field),
    priceCents: (body, field) => readWholeNumber(body, field, { min: 0 }),
};

test("readChanges reads only the fields present in the body", () => {
    assert.deepEqual(readChanges({ name: "Blue mug" }, productReaders), { name: "Blue mug" });
    assert.deepEqual(readChanges({}, productReaders), {});
});

test("readChanges keeps an explicit null so a field can be cleared", () => {
    const readers = { note: (body, field) => readText(body, field, { optional: true }) };
    assert.deepEqual(readChanges({ note: null }, readers), { note: null });
});

test("readChanges throws on an invalid present field", () => {
    assert.throws(() => readChanges({ name: "Mug", priceCents: -5 }, productReaders), {
        status: 400,
        message: "priceCents must be at least 0",
    });
});

test("readChanges treats a body that is not an object as empty", () => {
    const readers = { name: (body, field) => readText(body, field) };
    assert.deepEqual(readChanges(["name"], readers), {});
    assert.deepEqual(readChanges(undefined, readers), {});
});
