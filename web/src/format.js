const MONEY_PATTERN = /^(-?)(\d+)(?:\.(\d{0,2}))?$/;

export function centsToText(cents) {
    const sign = cents < 0 ? "-" : "";
    const absolute = Math.abs(cents);
    const whole = Math.floor(absolute / 100);
    const fraction = String(absolute % 100).padStart(2, "0");
    return `${sign}${whole}.${fraction}`;
}

export function textToCents(text) {
    const match = MONEY_PATTERN.exec(String(text).trim());
    if (match === null) {
        return Number.NaN;
    }
    const [, sign, whole, fraction = ""] = match;
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    if (!Number.isSafeInteger(cents)) {
        return Number.NaN;
    }
    return sign === "-" ? -cents : cents;
}
