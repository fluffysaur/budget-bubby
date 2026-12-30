/**
 * "Left to Spend" on Home, in two parts that sit inside the greeting band:
 * the figure beside Bubby, then a meter with a pace tick and a card per
 * category (three at first). Tapping a category opens its detail.
 */

import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { MeterBar, Skeleton, TooltipPopover } from "../ui";
import { CurrencyText } from "../ui/CurrencyText";
import { CategoryMeterCard } from "./CategoryMeterCard";
import { formatSGD } from "../../lib/currency";
import type { SpendableCategoryStatus } from "../../lib/financialFormulas";
import { useMoneyMask } from "../../hooks/useMoneyMask";

export interface SpendableCategoryItem {
    id: string;
    name: string;
    color: string;
    spent: number;
    allocated: number;
    remaining: number;
    pct: number;
    status?: SpendableCategoryStatus;
    ownerName?: string;
}

export interface SpendableSummary {
    totalAllocated: number;
    totalSpent: number;
    totalRemaining: number;
    totalPct: number;
    categories: SpendableCategoryItem[];
}

/** Categories shown before "+N More". */
export const PULSE_LIMIT = 3;

export const LeftToSpendFigure = React.memo(function LeftToSpendFigure({
    summary,
}: {
    summary: SpendableSummary;
}) {
    const mask = useMoneyMask();
    const isOverspent = summary.totalRemaining < 0;
    const label = isOverspent ? "Over by" : "Left to Spend";
    const tooltip = isOverspent
        ? `${formatSGD(Math.abs(summary.totalRemaining))} over ${formatSGD(summary.totalAllocated)} to spend. Can be offset by saving in past or future months.`
        : `Spend budget of ${formatSGD(summary.totalAllocated)} minus ${formatSGD(summary.totalSpent)} spent. The tick on the bar shows how much of the month has passed.`;

    return (
        <div
            role="region"
            aria-label="Left to Spend"
            className="@container min-w-0"
        >
            <div
                data-testid="left-to-spend-amount"
                className="text-(--text-ink)"
            >
                <CurrencyText
                    amount={Math.abs(summary.totalRemaining)}
                    size="home"
                    animate
                />
            </div>
            <div className="mt-0.5 flex items-center gap-1">
                <span className="text-sm font-bold text-(--text-muted)">
                    {label}
                </span>
                <TooltipPopover
                    title={label}
                    ariaLabel={`${label} info`}
                    align="left"
                >
                    {mask(tooltip)}
                </TooltipPopover>
            </div>
        </div>
    );
});

export interface LeftToSpendPulseProps {
    summary: SpendableSummary;
    /** Share of the month that has passed (0-1), for the pace tick. */
    elapsed?: number;
    onSelectCategory?: (categoryId: string) => void;
    onNavigateBudget?: () => void;
}

const linkClass =
    "inline-flex min-h-11 items-center gap-1 px-1 text-xs font-bold text-(--text-muted) hover:text-(--text-ink) transition-colors cursor-pointer";

export const LeftToSpendPulse = React.memo(function LeftToSpendPulse({
    summary,
    elapsed,
    onSelectCategory,
    onNavigateBudget,
}: LeftToSpendPulseProps) {
    const [showAll, setShowAll] = useState(false);
    const { categories } = summary;
    const shown = showAll ? categories : categories.slice(0, PULSE_LIMIT);
    const hidden = categories.length - PULSE_LIMIT;

    return (
        <div>
            <MeterBar
                value={summary.totalSpent}
                max={summary.totalAllocated}
                marker={
                    elapsed === undefined
                        ? undefined
                        : elapsed * summary.totalAllocated
                }
                size="md"
                aria-label="Spend budget progress"
            />

            {categories.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
                    {shown.map((cat) => (
                        <CategoryMeterCard
                            key={cat.id}
                            id={cat.id}
                            name={cat.name}
                            color={cat.color}
                            remaining={cat.remaining}
                            pct={cat.pct}
                            status={cat.status}
                            ownerName={cat.ownerName}
                            onSelect={onSelectCategory}
                        />
                    ))}
                </div>
            )}

            {(hidden > 0 || onNavigateBudget) && (
                <div className="flex items-center justify-between gap-3">
                    {hidden > 0 ? (
                        <button
                            type="button"
                            onClick={() => setShowAll((prev) => !prev)}
                            aria-expanded={showAll}
                            className={linkClass}
                        >
                            {showAll ? "Show Less" : `+${hidden} More`}
                        </button>
                    ) : (
                        <span />
                    )}
                    {onNavigateBudget && (
                        <button
                            type="button"
                            onClick={onNavigateBudget}
                            className={linkClass}
                        >
                            <span>View Budget</span>
                            <ChevronRight
                                className="h-3.5 w-3.5 shrink-0"
                                strokeWidth={2.5}
                                aria-hidden="true"
                            />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
});

export function LeftToSpendFigureSkeleton() {
    return (
        <div aria-hidden="true" className="space-y-0.5">
            <Skeleton className="h-10 w-48 max-w-full sm:h-12" />
            <Skeleton className="h-5 w-24" />
        </div>
    );
}

export function LeftToSpendPulseSkeleton() {
    return (
        <div aria-hidden="true">
            <Skeleton className="h-2.5 w-full rounded-full" />
            <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
                {Array.from({ length: PULSE_LIMIT }, (_, i) => (
                    <Skeleton key={i} className="h-20 rounded-2xl" />
                ))}
            </div>
        </div>
    );
}
