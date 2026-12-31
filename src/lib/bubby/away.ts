/**
 * There is only ever one of your Bubby on Home. While Bubby stands on the
 * bottom menu with news, the greeting and the header leave their spot empty.
 */

import { useSyncExternalStore } from "react";

let away = false;
const listeners = new Set<() => void>();

export function setBubbyAway(next: boolean): void {
    if (away === next) return;
    away = next;
    listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
};

export function useBubbyAway(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => away,
        () => false,
    );
}
