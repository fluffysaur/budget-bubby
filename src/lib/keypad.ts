/**
 * The in-app number keypad acts like a hardware keyboard: each press is sent
 * to the focused field as real key and input events, so the field's own typing
 * rules apply. `KeypadDock` draws it; a field opts in with `data-keypad`.
 */

/** What the bottom left key types: a second pair of cents, or the point. */
export type KeypadMode = "cents" | "decimal" | "whole";

export const TOUCH_QUERY = "(pointer: coarse)";

/** Phones and tablets, where a focused text field covers half the screen. */
export function isTouchDevice(): boolean {
    return (
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        Boolean(window.matchMedia(TOUCH_QUERY)?.matches)
    );
}

/** The field the keypad should type into, or null when `target` isn't one. */
export function asKeypadInput(target: unknown): HTMLInputElement | null {
    return target instanceof HTMLInputElement &&
        Boolean(target.dataset.keypad) &&
        target.getAttribute("inputmode") === "none" &&
        !target.disabled &&
        !target.readOnly
        ? target
        : null;
}

/** Opens a keyboard on touch screens when focused. */
export function isTypingField(el: Element | null): boolean {
    if (el instanceof HTMLTextAreaElement) return true;
    return (
        el instanceof HTMLInputElement &&
        !["button", "checkbox", "radio", "range", "submit"].includes(el.type)
    );
}

function setNativeValue(input: HTMLInputElement, value: string) {
    // React's own setter would hide the change from its onChange
    Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
    )?.set?.call(input, value);
}

/** Sends one key ("7", ".", "Backspace", "Enter") to the field. */
export function pressKeypadKey(input: HTMLInputElement, key: string): void {
    const isUnhandled = input.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
    if (!isUnhandled || key === "Enter") return;

    const text = input.value;
    const end = input.selectionEnd ?? text.length;
    let start = input.selectionStart ?? text.length;
    const isDelete = key === "Backspace";
    if (isDelete && start === end) {
        if (start === 0) return;
        start -= 1;
    }
    const typed = isDelete ? "" : key;
    setNativeValue(input, text.slice(0, start) + typed + text.slice(end));
    const caret = start + typed.length;
    input.setSelectionRange(caret, caret);
    input.dispatchEvent(
        new InputEvent("input", {
            bubbles: true,
            inputType: isDelete ? "deleteContentBackward" : "insertText",
            data: isDelete ? null : key,
        }),
    );
}
