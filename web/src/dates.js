const dayText = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

export function addDays(date, amount) {
    const value = new Date(`${date}T00:00:00.000Z`);
    value.setUTCDate(value.getUTCDate() + amount);
    return value.toISOString().slice(0, 10);
}

export function mondayOf(date) {
    const value = new Date(`${date}T00:00:00.000Z`);
    const offset = (value.getUTCDay() + 6) % 7;
    return addDays(date, -offset);
}

export function todayText() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function minutesOf(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

export function addMinutes(time, minutes) {
    const [hours, mins] = time.split(":").map(Number);
    const total = hours * 60 + mins + minutes;
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function dayTitle(date) {
    const value = new Date(`${date}T00:00:00.000Z`);
    return `${weekdays[value.getUTCDay()]} ${value.getUTCDate()} ${months[value.getUTCMonth()]}`;
}

export function formatDay(date) {
    return dayText.format(new Date(`${date}T00:00:00.000Z`));
}

export function formatWeek(date) {
    const value = new Date(`${date}T00:00:00.000Z`);
    return `Week of ${dayText.format(value)}`;
}

export function dayParts(date) {
    const value = new Date(`${date}T00:00:00.000Z`);
    return { short: new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" }).format(value), number: value.getUTCDate() };
}
