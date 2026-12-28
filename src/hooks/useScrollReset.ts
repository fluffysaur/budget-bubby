/**
 * Sends a swipeable strip back to its first slide without fighting the user:
 * a request made mid-swipe waits until the finger is up and the strip has
 * stopped moving. Spread `handlers` on the scroller and call `noteScroll` from
 * its scroll listener.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";

/** Quiet time after the last scroll event before the strip counts as still. */
export const SCROLL_SETTLE_MS = 150;

export function useScrollReset(scrollToFirst: (instant: boolean) => void) {
    const touching = useRef(false);
    const pending = useRef(false);
    const lastMoveAt = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const flush = useCallback(
        function run() {
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
            if (!pending.current || touching.current) return;
            const wait = lastMoveAt.current + SCROLL_SETTLE_MS - Date.now();
            if (wait > 0) {
                timer.current = setTimeout(run, wait);
                return;
            }
            pending.current = false;
            scrollToFirst(false);
        },
        [scrollToFirst],
    );

    useEffect(
        () => () => {
            if (timer.current) clearTimeout(timer.current);
        },
        [],
    );

    /** Glide back once the strip is still. */
    const requestReset = useCallback(() => {
        pending.current = true;
        flush();
    }, [flush]);

    /** Jump back now, e.g. when the app returns to the foreground. */
    const resetNow = useCallback(() => {
        // The touchend is lost when the app is left mid-swipe
        touching.current = false;
        pending.current = false;
        scrollToFirst(true);
    }, [scrollToFirst]);

    const noteScroll = useCallback(() => {
        lastMoveAt.current = Date.now();
    }, []);

    const handlers = useMemo(() => {
        const release = () => {
            touching.current = false;
            // Leave time for the momentum scroll to start
            lastMoveAt.current = Date.now();
            flush();
        };
        return {
            onTouchStart: () => {
                touching.current = true;
            },
            onTouchEnd: release,
            onTouchCancel: release,
        };
    }, [flush]);

    return { requestReset, resetNow, noteScroll, handlers };
}
