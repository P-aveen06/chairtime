import { afterEach, describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";

function stubFetch(reply) {
    const fetchMock = vi.fn(async () => reply);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

function jsonReply(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("request", () => {
    it("sends a GET under /api and returns the parsed JSON", async () => {
        const fetchMock = stubFetch(jsonReply([{ id: 1 }]));

        await expect(request("GET", "/products")).resolves.toEqual([{ id: 1 }]);
        expect(fetchMock).toHaveBeenCalledWith("/api/products", { method: "GET", headers: {}, body: undefined });
    });

    it("sends a JSON body with its content type", async () => {
        const fetchMock = stubFetch(jsonReply({ id: 2 }, 201));

        await request("POST", "/products", { name: "Blue mug" });
        expect(fetchMock).toHaveBeenCalledWith("/api/products", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: '{"name":"Blue mug"}',
        });
    });

    it("returns undefined for a 204 reply", async () => {
        stubFetch(new Response(null, { status: 204 }));

        await expect(request("DELETE", "/products/1")).resolves.toBeUndefined();
    });

    it("throws the error message the API sends", async () => {
        stubFetch(jsonReply({ error: "SKU already in use" }, 409));

        await expect(request("POST", "/products", {})).rejects.toThrow("SKU already in use");
    });

    it("throws a message with the status when an error reply has no error text", async () => {
        stubFetch(jsonReply({ detail: "nope" }, 500));

        await expect(request("GET", "/products")).rejects.toThrow("The request failed with status 500.");
    });

    it("throws the status message for an error reply with no body", async () => {
        stubFetch(new Response("", { status: 502 }));

        await expect(request("GET", "/products")).rejects.toThrow("The request failed with status 502.");
    });

    it("returns undefined for a successful reply with no body", async () => {
        stubFetch(new Response("", { status: 200 }));

        await expect(request("GET", "/products")).resolves.toBeUndefined();
    });

    it("throws a plain message when a reply is not JSON", async () => {
        stubFetch(new Response("<html>oops</html>", { status: 200 }));

        await expect(request("GET", "/products")).rejects.toThrow("The server sent a reply that was not JSON.");
    });

    it("throws a plain message when the network fails", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => {
                throw new TypeError("Failed to fetch");
            }),
        );

        await expect(request("GET", "/products")).rejects.toThrow(
            "Could not reach the server. Check your connection and try again.",
        );
    });
});
