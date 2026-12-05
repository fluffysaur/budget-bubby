import { useEffect, useRef } from "react";

export interface DateButtonProps {
    /** YYYY-MM-DD */
    value: string;
    onChange: (date: string) => void;
    /** Latest pickable day, YYYY-MM-DD. */
    max?: string;
    min?: string;
    disabled?: boolean;
    "aria-label": string;
    className?: string;
    /** Visible content: the formatted date, an icon, a label. */
    children: React.ReactNode;
}

/**
 * A real button that opens the native date picker. The date input sits
 * underneath, untouchable, so the whole button is the tap target (no
 * invisible corners) and the picker still anchors to it.
 */
export function DateButton({
    value,
    onChange,
    max,
    min,
    disabled,
    "aria-label": ariaLabel,
    className = "",
    children,
}: DateButtonProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const onChangeRef = useRef(onChange);

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    // Uncontrolled on purpose: browsing months/years in Chrome's picker
    // fires `input` (React's onChange) with an interim date. Only the
    // native `change` event means a day was actually picked.
    useEffect(() => {
        const input = inputRef.current;
        if (input && input.value !== value) input.value = value;
    }, [value]);

    useEffect(() => {
        const input = inputRef.current;
        if (!input) return;
        const handleChange = () => {
            if (input.value) onChangeRef.current(input.value);
        };
        input.addEventListener("change", handleChange);
        return () => input.removeEventListener("change", handleChange);
    }, []);

    const openPicker = () => {
        const input = inputRef.current;
        if (!input) return;
        try {
            if (typeof input.showPicker === "function") {
                input.showPicker();
                return;
            }
        } catch {
            // Fall through: focus + click opens the picker on older engines.
        }
        input.focus();
        input.click();
    };

    return (
        <span className="relative inline-flex min-w-0">
            <button
                type="button"
                aria-label={ariaLabel}
                disabled={disabled}
                onClick={openPicker}
                className={className}
            >
                {children}
            </button>
            <input
                ref={inputRef}
                type="date"
                tabIndex={-1}
                aria-hidden="true"
                data-testid="date-button-input"
                defaultValue={value}
                max={max}
                min={min}
                disabled={disabled}
                className="pointer-events-none absolute inset-0 h-full w-full opacity-0 text-base"
            />
        </span>
    );
}
