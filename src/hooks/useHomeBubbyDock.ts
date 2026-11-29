/**
 * Home scroll handoff: the greeting penguin reports whether it is on screen
 * (below the sticky header) and the header avatar docks in only when it is
 * not. A tiny external store, so a scroll only re-renders the two consumers.
 */

import { useEffect, useSyncExternalStore, type RefObject } from "react";

/** Shared layoutId so Bubby travels between the band and the header. */
export const HOME_BUBBY_LAYOUT_ID = "home-bubby";

let penguinVisible = true;
const listeners = new Set<() => void>();

export function setHomePenguinVisible(visible: boolean): void {
    if (penguinVisible === visible) return;
    penguinVisible = visible;
    listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
};

/** True once the Home greeting penguin has scrolled under the header. */
export function useHomeBubbyDocked(): boolean {
    return !useSyncExternalStore(
        subscribe,
        () => penguinVisible,
        () => true,
    );
}

/**
 * Observe the greeting penguin slot. The top root margin is the sticky
 * header height, so the handoff happens as it passes under the header.
 * Resets to "visible" on unmount so the next Home mount starts undocked.
 */
export function useObserveHomePenguin(ref: RefObject<Element | null>): void {
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === "undefined") return;
        const header = document.querySelector("header");
        const top = Math.round(
            header?.getBoundingClientRect().height ||
                (window.innerWidth >= 640 ? 64 : 56),
        );
        const io = new IntersectionObserver(
            (entries) => {
                const last = entries[entries.length - 1];
                if (last) setHomePenguinVisible(last.isIntersecting);
            },
            { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0 },
        );
        io.observe(el);
        return () => {
            io.disconnect();
            setHomePenguinVisible(true);
        };
    }, [ref]);
}
