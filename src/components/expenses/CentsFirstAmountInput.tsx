/**
 * CentsFirstAmountInput Component
 * Budget Bubby - Daily Ledger
 *
 * ATM / Cashier-style numeric amount input where typing digits shifts right-to-left:
 * - Initial: 0.00 (or 0 for zero-decimal currencies)
 * - Typing 1 -> 0.01
 * - Typing 2 -> 0.12
 * - Typing 5 -> 1.25
 * - Typing 0 -> 12.50
 * - Backspace shifts right (12.50 -> 1.25)
 * - Clear button or Escape key resets to 0.00
 * - Uses inputMode="numeric" for digits-only keypad on mobile
 * - Supports zero-decimal currencies (VND, JPY, KRW, IDR)
 * - Supports optional integrated virtual numeric keypad for fast mobile entry
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Delete } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { isZeroDecimalCurrency } from "../../lib/currencyConverter";
import { collapse } from "../../lib/motion";
import { playKeypadTap, playKeypadBackspace } from "../../lib/soundEffects";
import { haptics } from "../../lib/haptics";
import { FIELD_ERROR_TEXT_CLASS, fieldErrorId } from "../ui/fieldStyles";

export interface CentsFirstAmountInputProps {
    value?: number;
    onChange: (amount: number) => void;
    currencySymbol?: string;
    currencyCode?: string;
    id?: string;
    name?: string;
    placeholder?: string;
    autoFocus?: boolean;
    disabled?: boolean;
    className?: string;
    showKeypad?: boolean;
    inputRef?: React.Ref<HTMLInputElement>;
    "aria-label"?: string;
    /** Inline validation message shown under the amount. */
    error?: string;
}

export function CentsFirstAmountInput({
    value,
    onChange,
    currencySymbol = "S$",
    currencyCode,
    id = "expense-amount",
    name = "amount",
    autoFocus = false,
    disabled = false,
    className = "",
    showKeypad = false,
    inputRef,
    "aria-label": ariaLabelProp,
    error,
}: CentsFirstAmountInputProps) {
    const isZeroDecimal = isZeroDecimalCurrency(currencyCode);

    // Value stored in integer units (cents for decimal currencies, whole units for zero-decimal)
    const [internalUnits, setInternalUnits] = useState<number>(() => {
        if (value !== undefined && !isNaN(value) && value > 0) {
            return isZeroDecimal ? Math.round(value) : Math.round(value * 100);
        }
        return 0;
    });

    const internalInputRef = useRef<HTMLInputElement | null>(null);

    // Sync state synchronously if value prop changed externally
    const [prevValue, setPrevValue] = useState(value);
    if (value !== undefined && value !== prevValue) {
        setPrevValue(value);
        const targetUnits = isZeroDecimal
            ? Math.round(value)
            : Math.round(value * 100);
        if (targetUnits !== internalUnits) {
            setInternalUnits(targetUnits);
        }
    }

    // Also sync when isZeroDecimal changes
    useEffect(() => {
        if (value !== undefined) {
            const targetUnits = isZeroDecimal
                ? Math.round(value)
                : Math.round(value * 100);
            setInternalUnits(targetUnits);
        }
    }, [value, isZeroDecimal]);

    // Set ref helper
    const setRef = useCallback(
        (el: HTMLInputElement | null) => {
            internalInputRef.current = el;
            if (typeof inputRef === "function") {
                inputRef(el);
            } else if (inputRef) {
                Object.assign(inputRef, { current: el });
            }
        },
        [inputRef],
    );

    // Format display string
    const formattedDisplay = React.useMemo(() => {
        if (isZeroDecimal) {
            return internalUnits.toLocaleString("en-US");
        }
        const dollars = Math.floor(internalUnits / 100);
        const cents = internalUnits % 100;
        return `${dollars.toLocaleString("en-US")}.${cents.toString().padStart(2, "0")}`;
    }, [internalUnits, isZeroDecimal]);

    const updateUnits = useCallback(
        (nextUnits: number) => {
            const bounded = Math.max(0, Math.min(nextUnits, 999999999));
            setInternalUnits(bounded);
            const floatAmount = isZeroDecimal ? bounded : bounded / 100;
            onChange(floatAmount);
        },
        [isZeroDecimal, onChange],
    );

    const pushDigit = useCallback(
        (digit: number) => {
            if (disabled) return;
            const nextUnits = internalUnits * 10 + digit;
            updateUnits(nextUnits);
        },
        [disabled, internalUnits, updateUnits],
    );

    const popDigit = useCallback(() => {
        if (disabled) return;
        const nextUnits = Math.floor(internalUnits / 10);
        updateUnits(nextUnits);
    }, [disabled, internalUnits, updateUnits]);

    const pushDoubleZero = useCallback(() => {
        if (disabled) return;
        if (internalUnits > 0 && internalUnits < 9999999) {
            const nextUnits = internalUnits * 100;
            updateUnits(nextUnits);
        }
    }, [disabled, internalUnits, updateUnits]);

    const handleKeypadDigit = useCallback(
        (digit: number) => {
            if (disabled) return;
            haptics.tick();
            playKeypadTap(digit);
            pushDigit(digit);
        },
        [disabled, pushDigit],
    );

    const handleKeypadDoubleZero = useCallback(() => {
        if (disabled) return;
        haptics.tick();
        playKeypadTap(0);
        pushDoubleZero();
    }, [disabled, pushDoubleZero]);

    const handleKeypadBackspace = useCallback(() => {
        if (disabled) return;
        haptics.tick();
        playKeypadBackspace();
        popDigit();
    }, [disabled, popDigit]);

    const handleClear = useCallback(() => {
        if (disabled) return;
        updateUnits(0);
        internalInputRef.current?.focus();
    }, [disabled, updateUnits]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (disabled) return;

        if (e.key >= "0" && e.key <= "9") {
            e.preventDefault();
            const digit = parseInt(e.key, 10);
            pushDigit(digit);
        } else if (e.key === "Backspace") {
            e.preventDefault();
            popDigit();
        } else if (e.key === "Escape" || e.key === "Delete") {
            e.preventDefault();
            handleClear();
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (disabled) return;
        const raw = e.target.value.trim();
        if (!raw) {
            updateUnits(0);
            return;
        }

        const floatVal = parseFloat(raw.replace(/[^0-9.]/g, ""));
        if (isNaN(floatVal)) {
            updateUnits(0);
            return;
        }

        if (isZeroDecimal) {
            updateUnits(Math.round(floatVal));
        } else {
            if (
                raw.startsWith(formattedDisplay) ||
                raw.endsWith(formattedDisplay)
            ) {
                const digitsOnly = raw.replace(/\D/g, "");
                const parsed = parseInt(digitsOnly, 10);
                updateUnits(parsed);
            } else {
                updateUnits(Math.round(floatVal * 100));
            }
        }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault();
        if (disabled) return;
        const pasted = e.clipboardData.getData("text");
        const floatVal = parseFloat(pasted.replace(/[^0-9.]/g, ""));
        if (!isNaN(floatVal) && floatVal >= 0) {
            const targetUnits = isZeroDecimal
                ? Math.round(floatVal)
                : Math.round(floatVal * 100);
            updateUnits(targetUnits);
        }
    };

    useEffect(() => {
        if (!autoFocus) return;

        // Detect if device primarily uses touch / coarse pointer to prevent mobile keyboard pop-in jitter
        const isTouchDevice =
            typeof window !== "undefined" &&
            (window.matchMedia("(pointer: coarse)").matches ||
                "ontouchstart" in window);

        if (isTouchDevice) {
            return;
        }

        // Delay focus until drawer slide-up animation completes smoothly
        // Skip if the user already moved to another field, or their typing
        // would land in the amount box.
        const timer = setTimeout(() => {
            const active = document.activeElement as HTMLElement | null;
            const userIsEditing =
                active !== null &&
                active !== internalInputRef.current &&
                (active.isContentEditable ||
                    ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName));
            if (!userIsEditing) internalInputRef.current?.focus();
        }, 240);

        return () => clearTimeout(timer);
    }, [autoFocus]);

    const computedAriaLabel =
        ariaLabelProp ||
        (currencyCode ? `Amount in ${currencyCode}` : "Amount");

    return (
        <div className={`space-y-3 ${className}`}>
            {/* Display & Numeric Input Field */}
            <div
                onClick={() => internalInputRef.current?.focus()}
                className={`relative flex items-center justify-center rounded-2xl border ${error ? "border-(--accent-coral)" : "border-(--border-field) focus-within:border-(--peony)"} bg-(--bg-canvas) p-4 transition-colors focus-within:ring-2 focus-within:ring-(--peony)/35 focus-within:bg-(--bg-card) cursor-text`}
            >
                <span className="mr-2 text-2xl font-bold font-num text-(--text-muted) select-none">
                    {currencySymbol}
                </span>
                <input
                    ref={setRef}
                    id={id}
                    name={name}
                    type="text"
                    inputMode="numeric"
                    disabled={disabled}
                    aria-label={computedAriaLabel}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? fieldErrorId(id) : undefined}
                    value={formattedDisplay}
                    onKeyDown={handleKeyDown}
                    onChange={handleChange}
                    onPaste={handlePaste}
                    className="w-full text-center text-4xl sm:text-5xl font-num font-extrabold tracking-tight text-(--text-ink) bg-transparent outline-none"
                    placeholder={isZeroDecimal ? "0" : "0.00"}
                />
                {internalUnits > 0 && !disabled && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleClear();
                        }}
                        aria-label="Clear amount"
                        className="absolute right-2 top-1/2 -translate-y-1/2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-(--text-muted) hover:bg-(--pastel-coral-light) hover:text-rose-600 transition-colors cursor-pointer"
                    >
                        <Delete className="h-5 w-5" />
                    </button>
                )}
            </div>
            <AnimatePresence initial={false}>
                {error && (
                    <m.div key="amount-error" {...collapse}>
                        <p
                            id={fieldErrorId(id)}
                            className={`text-center ${FIELD_ERROR_TEXT_CLASS}`}
                        >
                            {error}
                        </p>
                    </m.div>
                )}
            </AnimatePresence>

            {/* Optional Integrated Virtual Keypad */}
            {showKeypad && (
                <div
                    data-testid="tactile-keypad-pocket"
                    className="rounded-2xl border border-(--border-subtle) bg-(--bg-cream) p-2 select-none"
                >
                    <div className="grid grid-cols-3 gap-1.5">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                            <button
                                key={digit}
                                type="button"
                                onClick={() => handleKeypadDigit(digit)}
                                className="flex h-11 items-center justify-center rounded-xl border border-(--border-slab) bg-(--bg-card) text-lg font-bold font-num text-(--text-ink) shadow-slab transition-press active:scale-[0.94] hover:bg-(--bg-canvas) cursor-pointer"
                            >
                                {digit}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={handleKeypadDoubleZero}
                            className="flex h-11 items-center justify-center rounded-xl border border-(--border-slab) bg-(--bg-card) text-base font-bold font-num text-(--text-muted) shadow-slab transition-press active:scale-[0.94] hover:bg-(--bg-canvas) cursor-pointer"
                        >
                            00
                        </button>
                        <button
                            type="button"
                            onClick={() => handleKeypadDigit(0)}
                            className="flex h-11 items-center justify-center rounded-xl border border-(--border-slab) bg-(--bg-card) text-lg font-bold font-num text-(--text-ink) shadow-slab transition-press active:scale-[0.94] hover:bg-(--bg-canvas) cursor-pointer"
                        >
                            0
                        </button>
                        <button
                            type="button"
                            onClick={handleKeypadBackspace}
                            aria-label="Backspace"
                            className="flex h-11 items-center justify-center rounded-xl border border-(--border-slab) bg-(--pastel-coral-light) text-(--accent-coral-ink) shadow-slab transition-press active:scale-[0.94] cursor-pointer"
                        >
                            <Delete className="h-5 w-5" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
export default CentsFirstAmountInput;
