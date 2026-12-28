import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CurrencyInput, type CurrencyInputProps } from "../CurrencyInput";
import { NumberField, type NumberFieldProps } from "../NumberField";

function Money({
    start = "",
    onValue,
    ...props
}: Partial<CurrencyInputProps> & {
    start?: string;
    onValue?: (v: string) => void;
}) {
    const [value, setValue] = useState(start);
    return (
        <>
            <CurrencyInput
                label="Amount"
                {...props}
                value={value}
                onValueChange={(v) => {
                    setValue(v);
                    onValue?.(v);
                }}
            />
            <button onClick={() => setValue("")}>Reset form</button>
        </>
    );
}

const input = () => screen.getByRole<HTMLInputElement>("textbox");

/** One keypad press, the way browsers report it. */
function press(key: string) {
    const el = input();
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const isDelete = key === "<";
    const from = isDelete && start === end ? Math.max(0, start - 1) : start;
    const text = el.value.slice(0, from) + (isDelete ? "" : key) + el.value.slice(end);
    const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
    )!.set!;
    setter.call(el, text);
    const caret = isDelete ? from : from + key.length;
    el.setSelectionRange(caret, caret);
    fireEvent(
        el,
        new InputEvent("input", {
            bubbles: true,
            inputType: isDelete ? "deleteContentBackward" : "insertText",
            data: isDelete ? null : key,
        }),
    );
}
const type = (keys: string) => [...keys].forEach(press);
const tap = () => {
    input().focus();
    fireEvent.click(input());
};

describe("CurrencyInput", () => {
    it("fills cents from the right and hands back a plain number", () => {
        const onValue = vi.fn();
        render(<Money entry="cents" onValue={onValue} />);
        expect(input()).toHaveAttribute("placeholder", "0.00");
        expect(input()).toHaveAttribute("inputmode", "numeric");
        tap();
        type("125000");
        expect(input()).toHaveValue("1,250.00");
        expect(onValue).toHaveBeenLastCalledWith("1250.00");
        type("<<<<<<");
        expect(input()).toHaveValue("");
        expect(onValue).toHaveBeenLastCalledWith("");
    });

    it("types planned amounts normally, with a decimal keypad", () => {
        const onValue = vi.fn();
        render(<Money onValue={onValue} />);
        expect(input()).toHaveAttribute("placeholder", "0");
        expect(input()).toHaveAttribute("inputmode", "decimal");
        tap();
        type("1250.5");
        expect(input()).toHaveValue("1,250.5");
        expect(onValue).toHaveBeenLastCalledWith("1250.5");
    });

    it("selects the number on tap, so typing replaces it", () => {
        render(<Money entry="cents" start="842.5" />);
        expect(input()).toHaveValue("842.50");
        tap();
        type("999");
        expect(input()).toHaveValue("9.99");
    });

    it("keeps the caret where it was when a comma moves", () => {
        render(<Money start="1234" />);
        tap();
        input().setSelectionRange(1, 1);
        press("9");
        expect(input()).toHaveValue("19,234");
        expect(input().selectionStart).toBe(3);
    });

    it("clears, stays focused and marks the form as changed", () => {
        render(<Money start="450" />);
        tap();
        fireEvent.click(screen.getByRole("button", { name: "Clear Amount" }));
        expect(input()).toHaveValue("");
        expect(input()).toHaveFocus();
        expect(input().dataset.userModified).toBe("true");
        expect(
            screen.queryByRole("button", { name: "Clear Amount" }),
        ).toBeNull();
    });

    it("flips a balance with +/−, also before anything is typed", () => {
        const onValue = vi.fn();
        render(<Money entry="cents" allowNegative onValue={onValue} />);
        const sign = screen.getByRole("button", { name: "Negative Amount" });
        fireEvent.click(sign);
        expect(sign).toHaveAttribute("aria-pressed", "true");
        tap();
        type("500");
        expect(onValue).toHaveBeenLastCalledWith("-5.00");
        fireEvent.click(sign);
        expect(onValue).toHaveBeenLastCalledWith("5.00");
        expect(sign).toHaveAttribute("aria-pressed", "false");
    });

    it("pastes a written amount", () => {
        const onValue = vi.fn();
        render(<Money entry="cents" onValue={onValue} />);
        tap();
        const paste = (text: string) =>
            fireEvent.paste(input(), { clipboardData: { getData: () => text } });
        paste("S$1,234.56");
        expect(onValue).toHaveBeenLastCalledWith("1234.56");
        paste("hello");
        expect(input()).toHaveValue("1,234.56");
    });

    it("drops cents for currencies without them", () => {
        render(<Money entry="cents" currency="JPY" />);
        expect(input()).toHaveAttribute("placeholder", "0");
        tap();
        type("1250");
        expect(input()).toHaveValue("1,250");
    });

    it("follows the form when it resets while the field is focused", () => {
        render(<Money entry="cents" />);
        tap();
        type("5");
        expect(input()).toHaveValue("0.05");
        fireEvent.click(screen.getByText("Reset form"));
        expect(input()).toHaveValue("");
    });
});

describe("NumberField", () => {
    it("steps inside its limits", () => {
        function Day() {
            const [value, setValue] = useState("30");
            return (
                <NumberField
                    label="Due day"
                    stepper={{ step: 1, min: 1, max: 31 }}
                    value={value}
                    onValueChange={setValue}
                />
            );
        }
        render(<Day />);
        const up = screen.getByRole("button", { name: "Increase Due day" });
        fireEvent.click(up);
        expect(input()).toHaveValue("31");
        expect(up).toBeDisabled();
        fireEvent.click(
            screen.getByRole("button", { name: "Decrease Due day" }),
        );
        expect(input()).toHaveValue("30");
    });

    it("keeps half-typed text when the caller stores a number", () => {
        function Rate() {
            const [rate, setRate] = useState(1);
            return (
                <NumberField
                    aria-label="Rate"
                    decimals={2}
                    value={String(rate)}
                    onValueChange={(v) => setRate(Number(v))}
                />
            );
        }
        render(<Rate />);
        tap();
        press("<");
        expect(input()).toHaveValue("");
        type("2.05");
        expect(input()).toHaveValue("2.05");
        fireEvent.blur(input());
        expect(input()).toHaveValue("2.05");
    });

    const locked = (props: Partial<NumberFieldProps>) =>
        render(
            <NumberField
                label="Limit"
                stepper={{ step: 10 }}
                value="50"
                onValueChange={vi.fn()}
                {...props}
            />,
        );

    it("shows its error and links it to the field", () => {
        locked({ error: "Enter an amount" });
        expect(input()).toHaveAccessibleDescription("Enter an amount");
        expect(input()).toBeInvalid();
    });

    it("locks its buttons when disabled", () => {
        locked({ disabled: true });
        screen
            .getAllByRole("button")
            .forEach((button) => expect(button).toBeDisabled());
    });
});
