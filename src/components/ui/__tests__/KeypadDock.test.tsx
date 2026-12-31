import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CentsFirstAmountInput } from "../../expenses/CentsFirstAmountInput";
import { CurrencyInput, type CurrencyInputProps } from "../CurrencyInput";
import { Input } from "../Input";
import { KeypadDock } from "../KeypadDock";
import { haptics } from "../../../lib/haptics";
import * as soundEffects from "../../../lib/soundEffects";

const original = window.matchMedia;
const setTouch = (isTouch: boolean) => {
    window.matchMedia = ((query: string) => ({
        matches: isTouch && query === "(pointer: coarse)",
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
    })) as typeof window.matchMedia;
};

function Field(props: Partial<CurrencyInputProps>) {
    const [value, setValue] = useState(props.value ?? "");
    return (
        <CurrencyInput
            aria-label="Price"
            {...props}
            value={value}
            onValueChange={setValue}
        />
    );
}

const dock = () => screen.queryByTestId("keypad-dock");
const key = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
const focus = (label: string) =>
    act(() => screen.getByLabelText(label).focus());

describe("KeypadDock", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        setTouch(true);
    });
    afterEach(() => {
        vi.useRealTimers();
        window.matchMedia = original;
    });

    it("opens for a money field and keeps the phone keyboard away", () => {
        render(
            <>
                <Field />
                <KeypadDock />
            </>,
        );
        expect(dock()).toBeNull();
        expect(screen.getByLabelText("Price")).toHaveAttribute(
            "inputmode",
            "none",
        );
        focus("Price");
        expect(dock()).toHaveTextContent("Price");
        expect(document.documentElement).toHaveAttribute("data-keypad-open");

        key("Done");
        act(() => vi.advanceTimersByTime(100));
        expect(dock()).toBeNull();
        expect(document.documentElement).not.toHaveAttribute(
            "data-keypad-open",
        );
    });

    it("types plain amounts, replacing the selected number first", () => {
        render(
            <>
                <Field value="646.25" />
                <KeypadDock />
            </>,
        );
        focus("Price");
        for (const k of ["1", "2", "Decimal point", "5"]) key(k);
        expect(screen.getByLabelText("Price")).toHaveValue("12.5");
        key("Backspace");
        key("Backspace");
        expect(screen.getByLabelText("Price")).toHaveValue("12");
    });

    it("fills cents from the right with 00", () => {
        render(
            <>
                <Field entry="cents" value="20" />
                <KeypadDock />
            </>,
        );
        focus("Price");
        key("4");
        key("2");
        key("00");
        expect(screen.getByLabelText("Price")).toHaveValue("42.00");
    });

    it("types into Add Expense with a sound and a tick per key", () => {
        const tap = vi
            .spyOn(soundEffects, "playKeypadTap")
            .mockImplementation(() => {});
        const back = vi
            .spyOn(soundEffects, "playKeypadBackspace")
            .mockImplementation(() => {});
        const tick = vi.spyOn(haptics, "tick").mockImplementation(() => false);
        const onChange = vi.fn();
        render(
            <>
                <CentsFirstAmountInput
                    onChange={onChange}
                    currencySymbol="S$"
                    currencyCode="SGD"
                />
                <KeypadDock />
            </>,
        );
        focus("Amount in SGD");
        key("4");
        expect(onChange).toHaveBeenLastCalledWith(0.04);
        expect(tap).toHaveBeenLastCalledWith(4);
        key("00");
        expect(onChange).toHaveBeenLastCalledWith(4);
        key("Backspace");
        expect(onChange).toHaveBeenLastCalledWith(0.4);
        expect(back).toHaveBeenCalledTimes(1);
        expect(tick).toHaveBeenCalledTimes(3);
        tap.mockRestore();
        back.mockRestore();
        tick.mockRestore();
    });

    it("sends Enter from Next", () => {
        const onEnter = vi.fn();
        render(
            <>
                <Field
                    data-keypad-next="true"
                    onKeyDown={(e) => e.key === "Enter" && onEnter()}
                />
                <KeypadDock />
            </>,
        );
        focus("Price");
        key("Next");
        expect(onEnter).toHaveBeenCalledTimes(1);
    });

    it("stays put while a tap elsewhere is still down, so the tap lands", () => {
        render(
            <>
                <Field />
                <button type="button">Other row</button>
                <KeypadDock />
            </>,
        );
        focus("Price");
        const other = screen.getByRole("button", { name: "Other row" });
        fireEvent.mouseDown(other);
        act(() => other.focus());
        act(() => vi.advanceTimersByTime(100));
        expect(dock()).not.toBeNull();
        fireEvent.mouseUp(other);
        act(() => vi.advanceTimersByTime(100));
        expect(dock()).toBeNull();
    });

    it("leaves text fields and mouse users alone", () => {
        const view = render(
            <>
                <Input aria-label="Note" />
                <KeypadDock />
            </>,
        );
        focus("Note");
        expect(dock()).toBeNull();
        view.unmount();

        setTouch(false);
        render(
            <>
                <Field />
                <KeypadDock />
            </>,
        );
        expect(screen.getByLabelText("Price")).toHaveAttribute(
            "inputmode",
            "decimal",
        );
        focus("Price");
        expect(dock()).toBeNull();
    });
});
