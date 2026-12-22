import { badRequest, notFound } from "./errors.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DIGITS_PATTERN = /^\d+$/;

function fieldsOf(body) {
    return body !== null && typeof body === "object" && !Array.isArray(body) ? body : {};
}

function isMissing(value) {
    return value === undefined || value === null;
}

function requiredError(field) {
    return badRequest(`${field} is required`);
}

function absent(field, optional) {
    if (optional) {
        return null;
    }
    throw requiredError(field);
}

function isRealDate(text) {
    const date = new Date(`${text}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function hasTextAroundAt(email) {
    const at = email.indexOf("@");
    return at !== -1 && email.slice(0, at).trim() !== "" && email.slice(at + 1).trim() !== "";
}

function readFormatted(body, field, optional, isValid, problem) {
    const text = readText(body, field, { optional });
    if (text === null || isValid(text)) {
        return text;
    }
    throw badRequest(`${field} ${problem}`);
}

function readPresent(body, field, optional, read) {
    const value = fieldsOf(body)[field];
    return isMissing(value) ? absent(field, optional) : read(value);
}

export function readText(body, field, { optional = false } = {}) {
    return readPresent(body, field, optional, (value) => {
        if (typeof value !== "string") {
            throw badRequest(`${field} must be text`);
        }
        const text = value.trim();
        return text === "" ? absent(field, optional) : text;
    });
}

export function readWholeNumber(body, field, { min, max, optional = false } = {}) {
    return readPresent(body, field, optional, (value) => {
        if (!Number.isSafeInteger(value)) {
            throw badRequest(`${field} must be a whole number`);
        }
        if (min !== undefined && value < min) {
            throw badRequest(`${field} must be at least ${min}`);
        }
        if (max !== undefined && value > max) {
            throw badRequest(`${field} must be at most ${max}`);
        }
        return value;
    });
}

export function readEmail(body, field, { optional = false } = {}) {
    return readFormatted(body, field, optional, hasTextAroundAt, "must be an email address");
}

export function readChoice(body, field, choices, { fallback } = {}) {
    const value = fieldsOf(body)[field];
    if (isMissing(value)) {
        if (fallback !== undefined) {
            return fallback;
        }
        throw requiredError(field);
    }
    if (!choices.includes(value)) {
        throw badRequest(`${field} must be one of ${choices.join(", ")}`);
    }
    return value;
}

export function readDate(body, field, { optional = false } = {}) {
    const isDate = (text) => DATE_PATTERN.test(text) && isRealDate(text);
    return readFormatted(body, field, optional, isDate, "must be a real date like 2027-01-31");
}

export function readTime(body, field, { optional = false } = {}) {
    return readFormatted(body, field, optional, (text) => TIME_PATTERN.test(text), "must be a 24 hour time like 09:00");
}

export function readId(params, name) {
    const text = params[name];
    const id = Number(text);
    if (!DIGITS_PATTERN.test(text) || !Number.isSafeInteger(id) || id < 1) {
        throw notFound("Not found");
    }
    return id;
}

export function readChanges(body, readers) {
    const fields = fieldsOf(body);
    const changes = {};
    for (const [field, read] of Object.entries(readers)) {
        if (Object.hasOwn(fields, field)) {
            changes[field] = read(body, field);
        }
    }
    return changes;
}
