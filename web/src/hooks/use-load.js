import { useCallback, useEffect, useEffectEvent, useState } from "react";

function emptyState(depsKey) {
    return { depsKey, data: undefined, error: null, settledReloads: null };
}

export function useLoad(loader, deps) {
    const depsKey = JSON.stringify(deps);
    const [reloads, setReloads] = useState(0);
    const [state, setState] = useState(() => emptyState(depsKey));
    const runLoader = useEffectEvent(loader);

    let shown = state;
    // The deps changed: drop the old data and error in this render, before any reply for the new deps.
    if (state.depsKey !== depsKey) {
        shown = emptyState(depsKey);
        setState(shown);
    }

    useEffect(() => {
        let current = true;
        runLoader().then(
            (data) => {
                if (current) {
                    setState({ depsKey, data, error: null, settledReloads: reloads });
                }
            },
            (error) => {
                if (current) {
                    setState((previous) => ({ ...previous, error, settledReloads: reloads }));
                }
            },
        );
        return () => {
            current = false;
        };
    }, [depsKey, reloads]);

    const reload = useCallback(() => setReloads((count) => count + 1), []);
    return {
        data: shown.data,
        error: shown.error,
        loading: shown.data === undefined && shown.settledReloads !== reloads,
        reload,
    };
}
