import type { ReactNode } from "react";

/**
 * Accounts toolbar controls. Every control is 40px tall, with an invisible
 * extension that makes each tap target 44px.
 */

const WELL =
    "flex min-h-10 items-center gap-0.5 rounded-full bg-(--oat) p-1";

export interface SegmentedToggleProps<T extends string> {
    /** Accessible name for the group. */
    label: string;
    value: T;
    onChange: (value: T) => void;
    options: { value: T; label: string; content: ReactNode }[];
}

/** Two or more segments in an oat well; the selected one is a white pill, as in `SegmentedTabs`. */
export function SegmentedToggle<T extends string>({
    label,
    value,
    onChange,
    options,
}: SegmentedToggleProps<T>) {
    return (
        <div role="group" aria-label={label} className={`shrink-0 ${WELL}`}>
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    onClick={() => onChange(option.value)}
                    aria-label={option.label}
                    aria-pressed={value === option.value}
                    className={`relative inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center gap-1 rounded-full px-2 sm:px-2.5 text-sm transition-colors after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] ${
                        value === option.value
                            ? "bg-(--tab-on) font-bold text-(--text-ink) shadow-slab"
                            : "font-semibold text-(--text-muted) hover:text-(--text-ink)"
                    }`}
                >
                    {option.content}
                </button>
            ))}
        </div>
    );
}

export interface ToolbarPillProps {
    active?: boolean;
    onClick: () => void;
    children: ReactNode;
}

/** A single toolbar action in the same family as the toggles. */
export function ToolbarPill({
    active = false,
    onClick,
    children,
}: ToolbarPillProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            // Fixed width so "Edit" -> "Done" doesn't move the other controls
            className={`relative inline-flex min-h-10 min-w-20 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-sm font-bold transition-colors after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-[''] ${
                active
                    ? "bg-(--pastel-lilac) text-(--text-on-pastel)"
                    : "bg-(--control) text-(--text-ink) hover:brightness-97 dark:hover:brightness-115"
            }`}
        >
            {children}
        </button>
    );
}
