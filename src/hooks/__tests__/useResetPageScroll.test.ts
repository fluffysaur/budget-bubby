import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    PAGE_SCROLL_RESET_DELAY_MS,
    useResetPageScroll,
} from "../useResetPageScroll";

describe("useResetPageScroll", () => {
    const scrollTo = vi.fn();
    let viewport: EventTarget & { scale: number };

    const setPageScroll = (value: number) => vi.stubGlobal("scrollY", value);
    const settle = () => vi.advanceTimersByTime(PAGE_SCROLL_RESET_DELAY_MS);
    const focusField = (type = "text") => {
        const input = document.createElement("input");
        input.type = type;
        document.body.appendChild(input);
        input.focus();
        return input;
    };

    beforeEach(() => {
        vi.useFakeTimers();
        viewport = Object.assign(new EventTarget(), { scale: 1 });
        vi.stubGlobal("visualViewport", viewport);
        vi.stubGlobal("scrollTo", scrollTo);
        setPageScroll(62);
    });

    afterEach(() => {
        document.body.innerHTML = "";
        scrollTo.mockReset();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it("returns the page to the top after a field loses focus", () => {
        renderHook(() => useResetPageScroll());
        const input = focusField();

        input.blur();
        expect(scrollTo).not.toHaveBeenCalled();
        settle();

        expect(scrollTo).toHaveBeenCalledWith(0, 0);
    });

    it("resets on viewport resize when a focused field was removed", () => {
        renderHook(() => useResetPageScroll());
        focusField().remove();

        viewport.dispatchEvent(new Event("resize"));
        settle();

        expect(scrollTo).toHaveBeenCalledWith(0, 0);
    });

    it("resets a page scroll that happens with no field focused", () => {
        renderHook(() => useResetPageScroll());

        window.dispatchEvent(new Event("scroll"));
        settle();

        expect(scrollTo).toHaveBeenCalledWith(0, 0);
    });

    it("leaves the page alone while typing", () => {
        renderHook(() => useResetPageScroll());
        focusField("number");

        window.dispatchEvent(new Event("scroll"));
        viewport.dispatchEvent(new Event("resize"));
        settle();

        expect(scrollTo).not.toHaveBeenCalled();
    });

    it("does not treat a focused checkbox as typing", () => {
        renderHook(() => useResetPageScroll());
        focusField("checkbox");

        window.dispatchEvent(new Event("scroll"));
        settle();

        expect(scrollTo).toHaveBeenCalledWith(0, 0);
    });

    it("leaves the page alone while pinch-zoomed", () => {
        renderHook(() => useResetPageScroll());
        viewport.scale = 2;

        window.dispatchEvent(new Event("scroll"));
        settle();

        expect(scrollTo).not.toHaveBeenCalled();
    });

    it("does nothing when the page is already at the top", () => {
        setPageScroll(0);
        renderHook(() => useResetPageScroll());

        window.dispatchEvent(new Event("scroll"));
        settle();

        expect(scrollTo).not.toHaveBeenCalled();
    });

    it("stops listening after unmount", () => {
        const { unmount } = renderHook(() => useResetPageScroll());
        window.dispatchEvent(new Event("scroll"));

        unmount();
        viewport.dispatchEvent(new Event("resize"));
        settle();

        expect(scrollTo).not.toHaveBeenCalled();
    });
});
