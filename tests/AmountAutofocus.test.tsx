/**
 * Delayed amount autofocus must not steal focus from a field the user
 * already moved to, or their typing lands in the amount box (#311).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { CentsFirstAmountInput } from "../src/components/expenses/CentsFirstAmountInput";

function Form() {
    return (
        <>
            <CentsFirstAmountInput
                onChange={vi.fn()}
                currencySymbol="S$"
                currencyCode="SGD"
                autoFocus
            />
            <input aria-label="Description" />
        </>
    );
}

// jsdom exposes ontouchstart, which the input treats as a touch device (no
// autofocus). Hide it so these tests exercise the desktop path.
function hideTouch(): () => void {
    let owner: object | null = window;
    while (
        owner &&
        !Object.prototype.hasOwnProperty.call(owner, "ontouchstart")
    )
        owner = Object.getPrototypeOf(owner);
    if (!owner) return () => {};
    const desc = Object.getOwnPropertyDescriptor(owner, "ontouchstart")!;
    delete (owner as Record<string, unknown>).ontouchstart;
    return () => Object.defineProperty(owner, "ontouchstart", desc);
}

describe("CentsFirstAmountInput autofocus", () => {
    let restoreTouch: () => void = () => {};
    beforeEach(() => {
        restoreTouch = hideTouch();
    });
    afterEach(() => {
        restoreTouch();
        vi.useRealTimers();
    });

    it("focuses the amount once the open animation settles", () => {
        vi.useFakeTimers();
        render(<Form />);
        act(() => {
            vi.advanceTimersByTime(300);
        });
        expect(screen.getByLabelText("Amount in SGD")).toHaveFocus();
    });

    it("leaves focus alone if the user already moved to another field", () => {
        vi.useFakeTimers();
        render(<Form />);
        const description = screen.getByLabelText("Description");
        act(() => {
            description.focus();
        });
        act(() => {
            vi.advanceTimersByTime(300);
        });
        expect(description).toHaveFocus();
    });
});
