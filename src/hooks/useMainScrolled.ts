/**
 * True once the page has scrolled under the floating header. The header fades
 * its veil in from here, so at rest nothing covers the page title. Scroll
 * events don't bubble, hence the capture listener; React only re-renders when
 * the answer changes.
 */

import { useSyncExternalStore } from "react";

const THRESHOLD_PX = 4;

function subscribe(onChange: () => void): () => void {
    const options = { capture: true, passive: true };
    document.addEventListener("scroll", onChange, options);
    return () => document.removeEventListener("scroll", onChange, options);
}

/** `past` is how far, in px, counts as scrolled. */
export function useMainScrolled(past = THRESHOLD_PX): boolean {
    return useSyncExternalStore(
        subscribe,
        () => (document.querySelector("main")?.scrollTop ?? 0) > past,
        () => false,
    );
}
