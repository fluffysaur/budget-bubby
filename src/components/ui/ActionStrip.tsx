import React from "react";

/**
 * A page's side actions. Phones get one white strip of equal parts, each an
 * icon above a word like the bottom bar, so it fits at large text sizes.
 * From `md` up they are ordinary neutral pills.
 */
export function ActionStrip({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex rounded-3xl bg-(--bg-card) p-1 shadow-slab md:flex-wrap md:gap-2 md:rounded-none md:bg-transparent md:p-0 md:shadow-none">
            {children}
        </div>
    );
}

export interface ActionStripButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    icon: React.ReactNode;
    children: React.ReactNode;
    /** How many are on, e.g. filters. Hidden at 0. */
    count?: number;
    /** Something is waiting. Say what in `aria-label`. */
    dot?: boolean;
}

export function ActionStripButton({
    icon,
    children,
    count = 0,
    dot = false,
    className = "",
    ...props
}: ActionStripButtonProps) {
    return (
        <button
            type="button"
            className={`flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-[20px] px-0.5 py-1.5 text-xs font-semibold text-(--text-ink) transition-press select-none active:scale-[0.95] active:bg-(--oat) md:min-h-10 md:flex-none md:flex-row md:gap-2 md:rounded-full md:bg-(--bg-card) md:px-4 md:text-sm md:font-bold md:hover:brightness-97 dark:md:hover:brightness-115 ${className}`}
            {...props}
        >
            <span className="relative shrink-0 [&>svg]:h-5 [&>svg]:w-5 md:[&>svg]:h-4 md:[&>svg]:w-4">
                {icon}
                {count > 0 && (
                    <span className="absolute -top-1.5 -right-3.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-(--pastel-lilac) px-1 text-2xs font-bold tabular-nums text-(--text-on-pastel) md:-top-2.5 md:-right-2.5">
                        {count}
                    </span>
                )}
                {dot && (
                    <span
                        aria-hidden="true"
                        data-testid="action-dot"
                        className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-(--peony)"
                    />
                )}
            </span>
            <span className="whitespace-nowrap">{children}</span>
        </button>
    );
}
