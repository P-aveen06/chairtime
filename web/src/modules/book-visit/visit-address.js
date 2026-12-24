const choiceNames = ["service", "staff", "date", "start", "client"];

export function readChosen(searchParams) {
    return Object.fromEntries(choiceNames.map((name) => [name, searchParams.get(name) ?? ""]));
}

export function visitAddress(chosen, changes = {}) {
    const values = { ...chosen, ...changes };
    const params = new URLSearchParams();
    for (const name of choiceNames) {
        if (values[name]) params.set(name, values[name]);
    }
    const query = params.toString();
    if (!query) return "/book?";
    return `/book?${query}`;
}
