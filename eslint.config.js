import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import sonarjs from "eslint-plugin-sonarjs";
import globals from "globals";

export default [
    { ignores: ["**/node_modules/", "**/dist/", "**/coverage/"] },
    {
        ...js.configs.recommended,
        files: ["**/*.{js,jsx}"],
    },
    {
        ...sonarjs.configs.recommended,
        files: ["**/*.{js,jsx}"],
    },
    {
        files: ["eslint.config.js", "server/**/*.js", "web/vite.config.js"],
        languageOptions: { globals: globals.node },
        rules: { "no-unused-vars": ["error", { argsIgnorePattern: "^_" }] },
    },
    {
        ...reactHooks.configs.flat.recommended,
        files: ["web/{src,test}/**/*.{js,jsx}"],
        languageOptions: {
            globals: globals.browser,
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
    },
];
