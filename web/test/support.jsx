import { render } from "@testing-library/react";
import App from "../src/App.jsx";

export function renderApp(path, { modules } = {}) {
    window.history.replaceState(null, "", path);
    return render(<App modules={modules} />);
}

export function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((done, fail) => {
        resolve = done;
        reject = fail;
    });
    return { promise, resolve, reject };
}
