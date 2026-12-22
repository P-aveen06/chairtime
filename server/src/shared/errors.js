function httpError(status, message) {
    return Object.assign(new Error(message), { status });
}

export function badRequest(message) {
    return httpError(400, message);
}

export function notFound(message) {
    return httpError(404, message);
}

export function conflict(message) {
    return httpError(409, message);
}
