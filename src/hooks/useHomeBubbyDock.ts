/**
 * Home scroll handoff: the greeting penguin reports whether it is on screen
 * (below the sticky header) and the header avatar docks in only when it is
 * not. Phones only: on desktop both stay put. A tiny external store, so a scroll only re-renders the two consumers.
 */

import { useEffect, useSyncExternalStore, type RefObject } from "react";
import { useMediaQuery } from "./useMediaQuery";

/** Shared layoutId so Bubby travels between the band and the header. */
export const HOME_BUBBY_LAYOUT_ID = "home-bubby";

let penguinVisible = true;
let bandVisible = true;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function setHomePenguinVisible(visible: boolean): void {
    if (penguinVisible === visible) return;
    penguinVisible = visible;
    emit();
}

export function setHomeBandVisible(visible: boolean): void {
    if (bandVisible === visible) return;
    bandVisible = visible;
    emit();
}

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
};

/**
 * True once the Home greeting penguin has scrolled under the header. Never on
 * desktop, where the header always shows its own Bubby.
 */
export function useHomeBubbyDocked(): boolean {
    const isDesktop = useMediaQuery("(min-width: 768px)");
    const visible = useSyncExternalStore(
        subscribe,
        () => penguinVisible,
        () => true,
    );
    return !visible && !isDesktop;
}

/** True once the whole greeting band has scrolled under the header. */
export function useHomeBandPast(): boolean {
    return !useSyncExternalStore(
        subscribe,
        () => bandVisible,
        () => true,
    );
}

/** Watch an element against the area below the floating header. */
function useBelowHeader(
    ref: RefObject<Element | null>,
    report: (visible: boolean) => void,
): void {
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
                if (last) report(last.isIntersecting);
            },
            { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0 },
        );
        io.observe(el);
        return () => {
            io.disconnect();
            report(true);
        };
    }, [ref, report]);
}

/**
 * Observe the greeting penguin slot. The top root margin is the sticky
 * header height, so the handoff happens as it passes under the header.
 * Resets to "visible" on unmount so the next Home mount starts undocked.
 */
export function useObserveHomePenguin(ref: RefObject<Element | null>): void {
    useBelowHeader(ref, setHomePenguinVisible);
}

/**
 * Observe the greeting band. Once its bottom edge slides under the header,
 * the header veil turns to the page colour. Resets on unmount.
 */
export function useObserveHomeBand(ref: RefObject<Element | null>): void {
    useBelowHeader(ref, setHomeBandVisible);
}
