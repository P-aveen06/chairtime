export function routes(api) {
    api.get("/health", (_request, response) => {
        response.json({ status: "ok" });
    });
}
