import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCROLL_SETTLE_MS, useScrollReset } from "../useScrollReset";

describe("useScrollReset", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-11-12T10:00:00Z"));
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    function setup() {
        const toFirst = vi.fn();
        const hook = renderHook(() => useScrollReset(toFirst));
        return { toFirst, ...hook };
    }

    it("glides back at once when the strip is still", () => {
        const { toFirst, result } = setup();
        act(() => result.current.requestReset());
        expect(toFirst).toHaveBeenCalledExactlyOnceWith(false);
    });

    it("waits for the finger to lift and the scroll to stop", () => {
        const { toFirst, result } = setup();
        act(() => result.current.handlers.onTouchStart());
        act(() => result.current.requestReset());
        act(() => vi.advanceTimersByTime(5000));
        expect(toFirst).not.toHaveBeenCalled();

        act(() => result.current.handlers.onTouchEnd());
        // Momentum keeps the strip moving for a while
        for (let i = 0; i < 4; i++) {
            act(() => vi.advanceTimersByTime(SCROLL_SETTLE_MS - 50));
            act(() => result.current.noteScroll());
        }
        expect(toFirst).not.toHaveBeenCalled();
        act(() => vi.advanceTimersByTime(SCROLL_SETTLE_MS));
        expect(toFirst).toHaveBeenCalledExactlyOnceWith(false);
    });

    it("does nothing on release when no reset was asked for", () => {
        const { toFirst, result } = setup();
        act(() => result.current.handlers.onTouchStart());
        act(() => result.current.handlers.onTouchEnd());
        act(() => vi.advanceTimersByTime(5000));
        expect(toFirst).not.toHaveBeenCalled();
    });

    it("resetNow jumps at once, even if the app was left mid-swipe", () => {
        const { toFirst, result } = setup();
        act(() => result.current.handlers.onTouchStart());
        act(() => result.current.requestReset());
        act(() => result.current.resetNow());
        expect(toFirst).toHaveBeenCalledExactlyOnceWith(true);
        // The lost touch no longer blocks later resets
        act(() => result.current.requestReset());
        expect(toFirst).toHaveBeenCalledTimes(2);
    });

    it("drops a waiting reset on unmount", () => {
        const { toFirst, result, unmount } = setup();
        act(() => result.current.noteScroll());
        act(() => result.current.requestReset());
        unmount();
        act(() => vi.advanceTimersByTime(5000));
        expect(toFirst).not.toHaveBeenCalled();
    });
});
