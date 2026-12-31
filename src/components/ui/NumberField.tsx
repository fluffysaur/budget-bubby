/**
 * NumberField: the one base for every amount, percentage and count.
 * A slim box with a centred number and its unit beside it. − / + and +/− are
 * the ends of the box. Commas show while typing, but `onValueChange` always
 * gives a plain number string. Typing rules live in `lib/numberText`.
 * On touch devices the in-app keypad (`KeypadDock`) types into it; put
 * `data-keypad-next` on it to swap Done for Next, which sends Enter.
 */

import React, {
    forwardRef,
    useCallback,
    useId,
    useLayoutEffect,
    useReducer,
    useRef,
    useState,
} from "react";
import { Minus, Plus, X } from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { TOUCH_QUERY } from "../../lib/keypad";
import { collapse } from "../../lib/motion";
import {
    applyNumberEdit,
    caretFromEnd,
    formatNumberText,
    parseNumberText,
    stepNumber,
    type NumberEntry,
    type NumberRules,
} from "../../lib/numberText";
import {
    FIELD_ERROR_TEXT_CLASS,
    FIELD_LABEL_CLASS,
    describedBy,
    fieldContainerClass,
    fieldErrorId,
    fieldIdFromLabel,
    type FieldSize,
} from "./fieldStyles";

export interface NumberStepper {
    step: number;
    min?: number;
    max?: number;
    /** Replaces the default "next multiple of `step`". */
    onStep?: (direction: 1 | -1) => void;
    decreaseLabel?: string;
    increaseLabel?: string;
}

export interface NumberFieldProps extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    | "type"
    | "value"
    | "defaultValue"
    | "onChange"
    | "inputMode"
    | "min"
    | "max"
    | "step"
    | "prefix"
    | "size"
> {
    /** Plain number string: "1250.5", "-20" or "". Never grouped. */
    value: string;
    onValueChange: (value: string) => void;
    /** `cents` fills from the right; `plain` types normally (default). */
    entry?: NumberEntry;
    decimals?: number;
    prefix?: React.ReactNode;
    suffix?: React.ReactNode;
    /** Adds the +/− end. For balances only. */
    allowNegative?: boolean;
    stepper?: NumberStepper;
    label?: React.ReactNode;
    labelClassName?: string;
    containerClassName?: string;
    error?: string;
    /** `md` for forms (default), `sm` for dense rows, which have no clear button. */
    sizeVariant?: FieldSize;
    /** Borderless until hover or focus, right aligned, for tables. */
    quiet?: boolean;
    /** Off where there is no room for the clear button. */
    clearable?: boolean;
    /**
     * Text the caller handles itself, passed on and shown as typed
     * (e.g. "$300" in a budget's % box).
     */
    isShortcut?: (text: string) => boolean;
    "data-testid"?: string;
}

const BOX_CLASS =
    "relative flex w-full min-w-0 items-center overflow-hidden border text-(--text-ink) transition-colors cursor-text focus-within:bg-(--bg-card) focus-within:ring-2 focus-within:ring-(--peony)/35";

const BOX_SIZE_CLASS: Record<FieldSize, string> = {
    md: "h-12 rounded-2xl",
    sm: "h-11 rounded-xl",
};

// Mobile text stays at 16px or more so iOS Safari does not zoom on focus.
const TEXT_SIZE_CLASS: Record<FieldSize, string> = {
    md: "text-xl font-extrabold",
    sm: "text-base font-bold sm:text-sm",
};

const END_CLASS =
    "flex h-full w-12 shrink-0 cursor-pointer items-center justify-center border-(--border-subtle) text-(--text-ink) transition-colors hover:bg-(--bg-cream) focus-visible:bg-(--bg-cream) focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--peony) disabled:cursor-not-allowed disabled:opacity-40";

interface Draft {
    text: string;
    /** Caller's value when this was typed; null once the caller has moved on. */
    base: string | null;
}

export const NumberField = forwardRef<HTMLInputElement, NumberFieldProps>(
    (
        {
            value,
            onValueChange,
            entry = "plain",
            decimals = 0,
            prefix,
            suffix,
            allowNegative = false,
            stepper,
            label,
            labelClassName = "",
            containerClassName = "",
            className = "",
            error,
            sizeVariant = "md",
            quiet = false,
            clearable = sizeVariant === "md",
            isShortcut,
            id,
            placeholder,
            disabled,
            readOnly,
            onFocus,
            onBlur,
            onClick,
            onPaste,
            "aria-label": ariaLabel,
            "aria-invalid": ariaInvalid,
            "aria-describedby": ariaDescribedBy,
            ...props
        },
        ref,
    ) => {
        const usesKeypad = useMediaQuery(TOUCH_QUERY);
        const fallbackId = useId();
        const inputId =
            id ||
            (typeof label === "string" ? fieldIdFromLabel(label) : undefined) ||
            fallbackId;
        const errorId = error ? fieldErrorId(inputId) : undefined;

        const innerRef = useRef<HTMLInputElement | null>(null);
        const setRef = useCallback(
            (el: HTMLInputElement | null) => {
                innerRef.current = el;
                if (typeof ref === "function") ref(el);
                else if (ref) ref.current = el;
            },
            [ref],
        );

        // What was typed, kept while focused so callers that store numbers
        // don't turn "12." into "12" or a blank into 0 under the user.
        const [draft, setDraft] = useState<Draft | null>(null);
        if (draft && draft.base !== null && value !== draft.base) {
            setDraft({ ...draft, base: null });
        }
        const draftHolds =
            draft !== null &&
            (draft.base === value || Number(draft.text) === Number(value));
        const current = draftHolds ? draft.text : value;

        // +/− pressed before there is an amount to make negative.
        const [pendingMinus, setPendingMinus] = useState(false);
        const isBlankOrZero = current === "" || Number(current) === 0;
        const isNegative =
            allowNegative &&
            (isBlankOrZero ? pendingMinus : current.startsWith("-"));

        const rules: NumberRules = { entry, decimals, allowNegative };
        const display = isShortcut?.(current)
            ? current
            : formatNumberText(current, rules);
        const isLocked = Boolean(disabled || readOnly);

        // React moves the caret to the end when it rewrites the text, so put
        // it back after every edit, including ones that changed nothing.
        const caretRef = useRef<number | null>(null);
        const [editCount, countEdit] = useReducer((n: number) => n + 1, 0);
        useLayoutEffect(() => {
            const input = innerRef.current;
            if (caretRef.current === null || !input) return;
            if (document.activeElement === input) {
                const at = caretFromEnd(input.value, caretRef.current);
                input.setSelectionRange(at, at);
            }
            caretRef.current = null;
        }, [editCount]);

        const commit = (next: string, caret: number | null) => {
            const isFocused = document.activeElement === innerRef.current;
            setDraft(isFocused ? { text: next, base: value } : null);
            caretRef.current = caret;
            countEdit();
            if (next !== current) onValueChange(next);
        };

        /** Button edits fire no input event, so flag them for the discard prompt. */
        const commitFromButton = (next: string) => {
            if (innerRef.current) {
                innerRef.current.dataset.userModified = "true";
            }
            commit(next, 0);
        };

        const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const native = e.nativeEvent as Partial<InputEvent>;
            const raw = e.target.value;
            if (isShortcut?.(raw)) {
                commit(raw, 0);
                return;
            }
            const result = applyNumberEdit(
                {
                    raw,
                    caret: e.target.selectionStart ?? raw.length,
                    inputType: native.inputType,
                    data: native.data,
                    previous: display,
                    wasNegative: isNegative,
                },
                rules,
            );
            setPendingMinus(result.negative);
            commit(result.value, result.caretFromEnd);
        };

        const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
            onPaste?.(e);
            if (e.defaultPrevented) return;
            e.preventDefault();
            if (isLocked) return;
            const pasted = parseNumberText(
                e.clipboardData.getData("text"),
                rules,
            );
            if (pasted === "") return;
            setPendingMinus(pasted.startsWith("-"));
            commitFromButton(pasted);
        };

        // Select on tap, so typing replaces the number.
        const justFocused = useRef(false);
        const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
            justFocused.current = true;
            e.target.select();
            onFocus?.(e);
        };
        const handleMouseUp = (e: React.MouseEvent<HTMLInputElement>) => {
            // Stops the browser swapping the selection for a caret.
            if (justFocused.current) e.preventDefault();
        };
        const handleClick = (e: React.MouseEvent<HTMLInputElement>) => {
            const input = e.currentTarget;
            const text = input.value;
            const isFirstTap = justFocused.current;
            justFocused.current = false;
            const settle = () => {
                const isCaret = input.selectionStart === input.selectionEnd;
                // Leave typing and dragged selections alone.
                if (
                    !isCaret ||
                    input.value !== text ||
                    document.activeElement !== input
                ) {
                    return;
                }
                if (isFirstTap) input.select();
                else if (entry === "cents") {
                    // Cents only fill from the right.
                    input.setSelectionRange(text.length, text.length);
                }
            };
            settle();
            // Safari places its caret after the click event.
            requestAnimationFrame(() => requestAnimationFrame(settle));
            onClick?.(e);
        };
        const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
            justFocused.current = false;
            setDraft(null);
            onBlur?.(e);
        };

        const handleClear = () => {
            setPendingMinus(false);
            commitFromButton("");
            innerRef.current?.focus();
        };

        const toggleSign = () => {
            if (isBlankOrZero) {
                setPendingMinus((on) => !on);
                return;
            }
            commitFromButton(isNegative ? current.slice(1) : `-${current}`);
        };

        const amount = Number(current) || 0;
        const step = (direction: 1 | -1) => {
            if (!stepper) return;
            if (stepper.onStep) {
                if (innerRef.current) {
                    innerRef.current.dataset.userModified = "true";
                }
                setDraft(null);
                stepper.onStep(direction);
                return;
            }
            commitFromButton(String(stepNumber(amount, direction, stepper)));
        };

        const name =
            ariaLabel ?? (typeof label === "string" ? label : undefined);
        const named = (action: string) => (name ? `${action} ${name}` : action);
        const shownPlaceholder =
            placeholder ?? (entry === "cents" ? (0).toFixed(decimals) : "0");
        const hasClear = clearable && !isLocked;
        const isInvalid = Boolean(error) || ariaInvalid === true;
        /** Keep the keyboard open: pressing a button must not blur the field. */
        const keepFocus = (e: React.MouseEvent) => e.preventDefault();

        const surface = quiet
            ? `border-transparent bg-transparent hover:border-(--border-subtle) focus-within:border-(--peony) ${isInvalid ? "border-(--accent-coral)!" : ""}`
            : `bg-(--bg-canvas) ${isInvalid ? "border-(--accent-coral)" : "border-(--border-field) focus-within:border-(--peony)"}`;

        const unitClass = `shrink-0 select-none whitespace-nowrap font-semibold text-(--text-muted) ${sizeVariant === "md" ? "text-sm" : "text-xs"}`;

        return (
            <div
                className={fieldContainerClass(
                    containerClassName,
                    Boolean(label),
                )}
            >
                {label && (
                    <label
                        htmlFor={inputId}
                        className={`${FIELD_LABEL_CLASS} ${labelClassName}`}
                    >
                        {label}
                    </label>
                )}
                <div
                    data-keypad-field
                    className={`group/number ${BOX_CLASS} ${BOX_SIZE_CLASS[sizeVariant]} ${surface} ${disabled ? "cursor-not-allowed opacity-50" : ""} ${className}`}
                >
                    {stepper && (
                        <button
                            type="button"
                            aria-label={
                                stepper.decreaseLabel ?? named("Decrease")
                            }
                            disabled={isLocked || amount <= (stepper.min ?? 0)}
                            onMouseDown={keepFocus}
                            onClick={() => step(-1)}
                            className={`${END_CLASS} border-r bg-(--bg-card)`}
                        >
                            <Minus className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                    )}
                    {allowNegative && (
                        <button
                            type="button"
                            aria-label={named("Negative")}
                            aria-pressed={isNegative}
                            disabled={isLocked}
                            onMouseDown={keepFocus}
                            onClick={toggleSign}
                            className={`${END_CLASS} border-r font-num text-sm font-semibold ${isNegative ? "bg-(--pastel-lilac) text-(--text-on-pastel)!" : "bg-(--bg-card)"}`}
                        >
                            +/−
                        </button>
                    )}
                    <div
                        onClick={(e) => {
                            if (e.target !== innerRef.current) {
                                innerRef.current?.focus();
                            }
                        }}
                        className={`relative flex h-full min-w-0 flex-1 items-center gap-1.5 ${quiet ? "justify-end" : "justify-center"} ${sizeVariant === "md" ? (hasClear ? "px-9" : "px-2") : "px-2"}`}
                    >
                        {prefix && (
                            <span className={`${unitClass} font-num`}>
                                {prefix}
                            </span>
                        )}
                        <input
                            {...props}
                            ref={setRef}
                            id={inputId}
                            type="text"
                            inputMode={
                                usesKeypad
                                    ? "none"
                                    : entry === "plain" && decimals > 0
                                      ? "decimal"
                                      : "numeric"
                            }
                            data-keypad={
                                entry === "cents"
                                    ? "cents"
                                    : decimals > 0
                                      ? "decimal"
                                      : "whole"
                            }
                            autoComplete="off"
                            disabled={disabled}
                            readOnly={readOnly}
                            aria-label={ariaLabel}
                            aria-invalid={isInvalid ? true : undefined}
                            aria-describedby={describedBy(
                                errorId,
                                ariaDescribedBy,
                            )}
                            placeholder={shownPlaceholder}
                            value={display}
                            onChange={handleChange}
                            onPaste={handlePaste}
                            onFocus={handleFocus}
                            onMouseUp={handleMouseUp}
                            onClick={handleClick}
                            onBlur={handleBlur}
                            // Hugs the number so its unit sits right beside it.
                            style={{
                                width: `${(display || shownPlaceholder).length + 0.5}ch`,
                            }}
                            className={`h-full min-w-0 max-w-full bg-transparent p-0 font-num outline-none placeholder:text-(--text-faint) disabled:cursor-not-allowed ${quiet ? "text-right" : "text-center"} ${TEXT_SIZE_CLASS[sizeVariant]}`}
                        />
                        {suffix && <span className={unitClass}>{suffix}</span>}
                        {hasClear && display !== "" && (
                            <button
                                type="button"
                                tabIndex={-1}
                                aria-label={named("Clear")}
                                onMouseDown={keepFocus}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleClear();
                                }}
                                className="invisible absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center text-(--text-muted) hover:text-(--text-ink) group-focus-within/number:visible"
                            >
                                <X className="h-4 w-4" strokeWidth={2.5} />
                            </button>
                        )}
                    </div>
                    {stepper && (
                        <button
                            type="button"
                            aria-label={
                                stepper.increaseLabel ?? named("Increase")
                            }
                            disabled={
                                isLocked || amount >= (stepper.max ?? Infinity)
                            }
                            onMouseDown={keepFocus}
                            onClick={() => step(1)}
                            className={`${END_CLASS} border-l bg-(--bg-card)`}
                        >
                            <Plus className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                    )}
                </div>
                <AnimatePresence initial={false}>
                    {error && (
                        <m.div key="number-error" {...collapse}>
                            <p id={errorId} className={FIELD_ERROR_TEXT_CLASS}>
                                {error}
                            </p>
                        </m.div>
                    )}
                </AnimatePresence>
            </div>
        );
    },
);

NumberField.displayName = "NumberField";
export default NumberField;
