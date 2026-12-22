import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
    server: {
        proxy: {
            "/api": `http://localhost:${process.env.PORT ?? 3000}`,
        },
    },
    test: {
        environment: "jsdom",
        setupFiles: ["./test/setup.js"],
        coverage: {
            provider: "v8",
            include: ["src/**/*.{js,jsx}"],
            reporter: ["text", ["lcov", { projectRoot: fileURLToPath(new URL("../", import.meta.url)) }]],
            thresholds: { lines: 80 },
        },
    },
});
