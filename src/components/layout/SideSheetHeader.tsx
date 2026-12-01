import type { ReactNode } from "react";
import { X } from "lucide-react";

export interface SideSheetHeaderProps {
    icon: ReactNode;
    title: string;
    subtitle?: string;
    badge?: ReactNode;
    actions?: ReactNode;
    onClose: () => void;
    closeAriaLabel: string;
    closeTestId?: string;
}

/**
 * Shared sticky header bar for full-height side-sheet overlays (Notifications
 * on mobile and Bubby AI), keeping icon badge, title, and close button uniform.
 */
export function SideSheetHeader({
    icon,
    title,
    subtitle,
    badge,
    actions,
    onClose,
    closeAriaLabel,
    closeTestId,
}: SideSheetHeaderProps) {
    return (
        <div className="relative z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b-2 border-(--border-ink) bg-(--bg-card) px-4 shadow-cute-sm">
            <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--pastel-lilac) text-(--text-on-pastel) shadow-cute-sm">
                    {icon}
                </div>
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h2 className="truncate font-display text-sm font-black text-(--text-ink)">
                            {title}
                        </h2>
                        {badge}
                    </div>
                    {subtitle && (
                        <p className="truncate text-[11px] font-semibold text-(--text-muted)">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
                {actions}
                <button
                    type="button"
                    aria-label={closeAriaLabel}
                    data-testid={closeTestId}
                    onClick={onClose}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) text-(--text-ink) shadow-cute-sm hover:bg-(--bg-card) active:translate-x-0.5 active:translate-y-0.5"
                >
                    <X className="h-4 w-4" strokeWidth={2.5} />
                </button>
            </div>
        </div>
    );
}
