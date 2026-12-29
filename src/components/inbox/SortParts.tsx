/** Small pieces shared by the Sort Spend card, face-off and list. */

import { createElement, type ReactNode } from "react";
import { CreditCard as CreditCardIcon } from "lucide-react";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatSGD } from "../../lib/currency";
import { formatForeignAmount } from "../../lib/currencyConverter";
import type { Category } from "../../types/finance";
import { CurrencyText, type CurrencySize } from "../ui/CurrencyText";
import { sceneColor } from "./CategoryScene";

/** An amount in the currency it was captured in. */
export function CapturedAmount({
    amount,
    currency,
    size = "inline",
    className = "",
}: {
    amount: number;
    currency: string;
    size?: CurrencySize;
    className?: string;
}) {
    return (
        <CurrencyText
            formatted={formatCaptured(amount, currency)}
            size={size}
            className={className}
        />
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function formatCaptured(amount: number, currency: string): string {
    return currency === "SGD"
        ? formatSGD(amount, "SGD")
        : formatForeignAmount(amount, currency);
}

/** Square category icon on its colour; "?" when there is none yet. */
export function CategoryTile({
    category,
    isBill = false,
    isGoal = false,
    className = "h-10 w-10",
}: {
    category?: Category | null;
    isBill?: boolean;
    isGoal?: boolean;
    className?: string;
}) {
    const color = isBill || isGoal ? undefined : sceneColor(category);
    const settled = isBill || isGoal || category;
    return (
        <span
            aria-hidden="true"
            className={`flex shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) text-(--text-on-pastel) ${
                isBill || isGoal
                    ? "bg-(--pastel-lilac)"
                    : "bg-(--pastel-butter)"
            } ${className}`}
            style={color ? { backgroundColor: color } : undefined}
        >
            {settled ? (
                createElement(
                    isBill
                        ? CreditCardIcon
                        : getCategoryIconComponent(
                              isGoal ? "piggy-bank" : category?.icon,
                          ),
                    { className: "h-5 w-5", strokeWidth: 2.25 },
                )
            ) : (
                <span className="font-display text-lg leading-none font-black">
                    ?
                </span>
            )}
        </span>
    );
}

export interface PillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    icon?: ReactNode;
    selected?: boolean;
    children: ReactNode;
}

/** Rounded choice: a category, a name used before, Split. */
export function Pill({
    icon,
    selected,
    children,
    className = "",
    ...props
}: PillProps) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            className={`relative inline-flex min-h-10 max-w-full cursor-pointer items-center gap-1.5 rounded-full border-2 px-3 text-xs font-bold transition-press after:absolute after:-inset-1 after:content-[''] active:translate-x-0.5 active:translate-y-0.5 ${
                selected
                    ? "border-(--border-ink) bg-(--pastel-lilac) text-(--text-on-pastel) shadow-cute-sm"
                    : "border-(--border-subtle) bg-(--bg-cream) text-(--text-ink)"
            } ${className}`}
            {...props}
        >
            {icon}
            <span className="min-w-0 truncate">{children}</span>
        </button>
    );
}

export function CategoryPill({
    category,
    ...props
}: { category: Category } & Omit<PillProps, "icon" | "children">) {
    return (
        <Pill
            icon={createElement(getCategoryIconComponent(category.icon), {
                className: "h-4 w-4 shrink-0",
                strokeWidth: 2.25,
                "aria-hidden": true,
            })}
            {...props}
        >
            {category.name}
        </Pill>
    );
}
