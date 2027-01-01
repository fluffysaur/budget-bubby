/**
 * "Left to Spend" on Home, in two parts that sit inside the greeting band:
 * the figure beside Bubby, then a meter with a pace tick and "spent / budget".
 */

import React from "react";
import { MeterBar, Skeleton, TooltipPopover } from "../ui";
import { CurrencyText } from "../ui/CurrencyText";
import { SpentOfBudget } from "../ui/SpentOfBudget";
import { formatSGD } from "../../lib/currency";
import type { SpendableCategoryStatus } from "../../lib/financialFormulas";
import { useMoneyMask } from "../../hooks/useMoneyMask";

export interface SpendableCategoryItem {
    id: string;
    name: string;
    color: string;
    /** Preset icon id, as saved on the category. */
    icon?: string;
    spent: number;
    /** Spent, plus for Buffer what it covered: what the meter shows. */
    used: number;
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
                <span className="text-sm font-medium text-(--text-muted)">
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
}

export const LeftToSpendPulse = React.memo(function LeftToSpendPulse({
    summary,
    elapsed,
}: LeftToSpendPulseProps) {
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
            <SpentOfBudget
                spent={summary.totalSpent}
                budget={summary.totalAllocated}
                className="mt-1.5"
            />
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
            <Skeleton className="mt-1.5 h-4 w-28" />
        </div>
    );
}
