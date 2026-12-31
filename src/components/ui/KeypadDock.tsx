/**
 * KeypadDock: our own number keypad, docked to the bottom of the screen while
 * a number field has focus on a touch device. Mounted once in App. It sits
 * inside the open dialog so screen readers can reach it, and sets
 * `--keypad-inset` so sheets shrink to stay above it (see index.css).
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Delete } from "lucide-react";
import { haptics } from "../../lib/haptics";
import { playKeypadBackspace, playKeypadTap } from "../../lib/soundEffects";
import { asKeypadInput, pressKeypadKey } from "../../lib/keypad";
import { prefersReducedMotion } from "../../lib/motion";
import { Button } from "./Button";

const KEY_CLASS =
    "flex h-11 cursor-pointer items-center justify-center rounded-xl bg-(--bg-canvas) font-num text-lg font-bold text-(--text-ink) transition-press active:scale-[0.94] active:bg-(--pastel-lilac) active:text-(--text-on-pastel)";

function titleOf(input: HTMLInputElement): string {
    return (
        input.dataset.keypadTitle ??
        input.getAttribute("aria-label") ??
        input.labels?.[0]?.textContent ??
        ""
    ).replace(/\s*\*\s*$/, "");
}

export function KeypadDock() {
    const [input, setInput] = useState<HTMLInputElement | null>(null);
    const dockRef = useRef<HTMLDivElement>(null);
    /** Where the current tap began. */
    const tapStartRef = useRef<Node | null>(null);

    // Follow focus from field to field
    useEffect(() => {
        const sync = () => setInput(asKeypadInput(document.activeElement));
        // A press blurs the field before its click lands. Closing in between
        // would move the sheet and lose the tap, so wait for the press to end.
        let isPressing = false;
        const onMouseDown = () => {
            isPressing = true;
        };
        const onMouseUp = () => {
            isPressing = false;
            setTimeout(sync, 50);
        };
        // On blur the next field isn't focused yet
        const onFocusOut = () => {
            if (!isPressing) setTimeout(sync, 0);
        };
        const onFocusIn = () => {
            if (!isPressing || asKeypadInput(document.activeElement)) sync();
        };
        const onPointerDown = (e: PointerEvent) => {
            tapStartRef.current = e.target as Node | null;
        };
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("mousedown", onMouseDown, true);
        document.addEventListener("mouseup", onMouseUp, true);
        document.addEventListener("focusin", onFocusIn);
        document.addEventListener("focusout", onFocusOut);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown, true);
            document.removeEventListener("mousedown", onMouseDown, true);
            document.removeEventListener("mouseup", onMouseUp, true);
            document.removeEventListener("focusin", onFocusIn);
            document.removeEventListener("focusout", onFocusOut);
        };
    }, []);

    useEffect(() => {
        if (!input) return;
        // Safari keeps a field focused when something else is tapped. Go by
        // where the tap began: the sheet moves as the keypad opens, so the
        // finger can lift over something else.
        let isFirstTap = true;
        const onClick = () => {
            const target = tapStartRef.current;
            const field = input.closest("[data-keypad-field]") ?? input;
            if (
                !field.contains(target) &&
                !dockRef.current?.contains(target)
            ) {
                input.blur();
            } else if (isFirstTap && field.contains(target)) {
                // Same shift loses the "select on tap" that lets the first
                // digit replace the number; Safari moves its caret late
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => {
                        if (document.activeElement === input) input.select();
                    }),
                );
            }
            isFirstTap = false;
        };
        // A field that is removed never blurs
        const observer = new MutationObserver(() => {
            if (!input.isConnected) setInput(null);
        });
        observer.observe(document.body, { childList: true, subtree: true });
        document.addEventListener("click", onClick, true);
        return () => {
            observer.disconnect();
            document.removeEventListener("click", onClick, true);
        };
    }, [input]);

    useLayoutEffect(() => {
        if (!input || !dockRef.current) return;
        const root = document.documentElement;
        root.style.setProperty(
            "--keypad-inset",
            `${dockRef.current.offsetHeight}px`,
        );
        root.dataset.keypadOpen = "true";
        const frame = requestAnimationFrame(() => {
            const row =
                input.closest("[data-keypad-row]") ??
                input.closest("[data-keypad-field]") ??
                input;
            row.scrollIntoView?.({
                block: "nearest",
                behavior: prefersReducedMotion() ? "auto" : "smooth",
            });
        });
        return () => {
            cancelAnimationFrame(frame);
            root.style.removeProperty("--keypad-inset");
            delete root.dataset.keypadOpen;
        };
    }, [input]);

    if (!input) return null;

    const press = (keys: string[]) => {
        haptics.tick();
        if (keys[0] === "Backspace") playKeypadBackspace();
        else playKeypadTap(Number(keys[0]) || 0);
        // Each key builds on what the last one left in the field
        for (const key of keys) flushSync(() => pressKeypadKey(input, key));
    };
    const hasNext = input.dataset.keypadNext === "true";
    const isDecimal = input.dataset.keypad === "decimal";

    return createPortal(
        <div
            ref={dockRef}
            role="group"
            aria-label="Keypad"
            data-testid="keypad-dock"
            // Keep the field focused while its keys are pressed
            onMouseDown={(e) => e.preventDefault()}
            className="keypad-enter fixed inset-x-0 bottom-0 z-70 touch-manipulation border-t border-(--border-subtle) bg-(--bg-card) px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-dock select-none"
        >
            <div className="mx-auto max-w-md">
                <div className="flex items-center justify-between gap-3 px-1 pb-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-(--text-muted)">
                        {titleOf(input)}
                    </span>
                    <Button
                        variant="primary"
                        size="sm"
                        tabIndex={-1}
                        className="min-h-11 shrink-0"
                        onClick={() =>
                            hasNext
                                ? pressKeypadKey(input, "Enter")
                                : input.blur()
                        }
                    >
                        {hasNext ? "Next" : "Done"}
                    </Button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(
                        (digit) => (
                            <button
                                key={digit}
                                type="button"
                                tabIndex={-1}
                                onClick={() => press([digit])}
                                className={KEY_CLASS}
                            >
                                {digit}
                            </button>
                        ),
                    )}
                    <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => press(isDecimal ? ["."] : ["0", "0"])}
                        aria-label={isDecimal ? "Decimal point" : undefined}
                        className={KEY_CLASS}
                    >
                        {isDecimal ? "." : "00"}
                    </button>
                    <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => press(["0"])}
                        className={KEY_CLASS}
                    >
                        0
                    </button>
                    <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => press(["Backspace"])}
                        aria-label="Backspace"
                        className={KEY_CLASS}
                    >
                        <Delete className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
            </div>
        </div>,
        input.closest('[role="dialog"]') ?? document.body,
    );
}

export default KeypadDock;
