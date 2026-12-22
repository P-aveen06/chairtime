function parseJson(text) {
    try {
        return JSON.parse(text);
    } catch {
        throw new Error("The server sent a reply that was not JSON.");
    }
}

async function send(method, path, body) {
    const headers = body === undefined ? {} : { "Content-Type": "application/json" };
    try {
        return await fetch(`/api${path}`, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch {
        throw new Error("Could not reach the server. Check your connection and try again.");
    }
}

export async function request(method, path, body) {
    const response = await send(method, path, body);
    const text = await response.text();
    const reply = text === "" ? undefined : parseJson(text);
    if (!response.ok) {
        throw new Error(reply?.error ?? `The request failed with status ${response.status}.`);
    }
    return reply;
}
