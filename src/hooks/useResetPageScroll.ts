import { useEffect } from "react";

/** Long enough for the iOS keyboard dismiss animation to finish. */
export const PAGE_SCROLL_RESET_DELAY_MS = 300;

const NON_TYPING_INPUTS = new Set([
    "button",
    "checkbox",
    "color",
    "file",
    "image",
    "radio",
    "range",
    "reset",
    "submit",
]);

function isTyping(): boolean {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement) return !NON_TYPING_INPUTS.has(el.type);
    return (
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLElement && el.isContentEditable)
    );
}

/**
 * The document never scrolls (see index.css), but iOS still scrolls it to
 * reveal a focused field and can leave it there, sliding the header under the
 * status bar. Returns it to the top once nothing is being typed into.
 */
export function useResetPageScroll(): void {
    useEffect(() => {
        let timer: number | undefined;
        const viewport = window.visualViewport;

        const reset = () => {
            // Panning while pinch-zoomed is deliberate.
            const zoomed = (viewport?.scale ?? 1) > 1;
            if (zoomed || isTyping() || window.scrollY === 0) return;
            window.scrollTo(0, 0);
        };
        const schedule = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(reset, PAGE_SCROLL_RESET_DELAY_MS);
        };

        window.addEventListener("scroll", schedule, { passive: true });
        document.addEventListener("focusout", schedule);
        // Safari fires no blur when a focused field is removed, e.g. on save.
        viewport?.addEventListener("resize", schedule);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("scroll", schedule);
            document.removeEventListener("focusout", schedule);
            viewport?.removeEventListener("resize", schedule);
        };
    }, []);
}
