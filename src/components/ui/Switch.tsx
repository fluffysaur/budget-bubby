/**
 * Switch primitive: labelled on/off toggle with an optional hint line.
 */

import type { ReactNode } from "react";

export interface SwitchButtonProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    id?: string;
    disabled?: boolean;
    testId?: string;
}

/** The toggle on its own, for rows that lay out their own text. */
export function SwitchButton({
    checked,
    onChange,
    label,
    id,
    disabled,
    testId,
}: SwitchButtonProps) {
    return (
        <button
            id={id}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            data-testid={testId}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 ease-in-out after:absolute after:-inset-2 after:content-[''] focus:outline-none focus-visible:ring-2 focus-visible:ring-(--peony) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg-card) disabled:cursor-not-allowed disabled:opacity-50 ${
                checked ? "bg-(--peony)" : "bg-(--border-field)"
            }`}
        >
            <span
                className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ease-in-out motion-reduce:transition-none ${
                    checked ? "translate-x-5" : "translate-x-0"
                }`}
            />
        </button>
    );
}

export interface SwitchProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    hint?: ReactNode;
    id?: string;
    disabled?: boolean;
}

export function Switch({
    checked,
    onChange,
    label,
    hint,
    id,
    disabled,
}: SwitchProps) {
    return (
        <div className="flex min-h-11 items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-(--text-ink)">
                    {label}
                </span>
                {hint && (
                    <span className="block text-xs text-(--text-muted)">
                        {hint}
                    </span>
                )}
            </div>
            <SwitchButton
                id={id}
                checked={checked}
                onChange={onChange}
                label={label}
                disabled={disabled}
            />
        </div>
    );
}

export default Switch;
