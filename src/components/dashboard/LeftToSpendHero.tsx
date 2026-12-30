/**
 * "Left to Spend" on Home, in two parts that sit inside the greeting band:
 * the figure beside Bubby, then a meter with a pace tick and a swipeable row
 * of category cards. Tapping a category opens its detail.
 */

import React from "react";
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
    /** Preset icon id, as saved on the category. */
    icon?: string;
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

/** Cards that fit a phone's width; more than this and the next one peeks in. */
const ROW_FIT = 3;

/* Bleeds to the screen edges like the alerts strip. The vertical padding keeps
   card shadows and focus rings from being clipped. Focus scrolls a card in,
   as browsers leave a partly shown one where it is. */
const ROW_CLASS =
    "-mx-4 mt-3 flex items-stretch gap-2.5 overflow-x-auto overscroll-x-contain snap-x snap-mandatory no-scrollbar px-4 py-1 scroll-px-4 sm:-mx-6 sm:gap-3.5 sm:px-6 sm:scroll-px-6 lg:-mx-1 lg:px-1 lg:scroll-px-1";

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
    onSelectCategory?: (categoryId: string) => void;
    onNavigateBudget?: () => void;
}

const linkClass =
    "inline-flex min-h-11 items-center gap-1 px-1 text-xs font-semibold text-(--text-muted) hover:text-(--text-ink) transition-colors cursor-pointer";

export const LeftToSpendPulse = React.memo(function LeftToSpendPulse({
    summary,
    elapsed,
    onSelectCategory,
    onNavigateBudget,
}: LeftToSpendPulseProps) {
    const { categories } = summary;
    const cardClass =
        categories.length > ROW_FIT
            ? "shrink-0 snap-start basis-[calc((100%-1.5rem)/2.5)] sm:basis-44 sm:grow"
            : "shrink-0 snap-start basis-[calc((100%-1.25rem)/3)] sm:basis-[calc((100%-1.75rem)/3)]";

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
                <div
                    data-testid="category-row"
                    className={ROW_CLASS}
                    onFocus={(e) =>
                        e.target.scrollIntoView?.({
                            block: "nearest",
                            inline: "nearest",
                        })
                    }
                >
                    {categories.map((cat) => (
                        <CategoryMeterCard
                            key={cat.id}
                            id={cat.id}
                            name={cat.name}
                            color={cat.color}
                            icon={cat.icon}
                            remaining={cat.remaining}
                            pct={cat.pct}
                            status={cat.status}
                            ownerName={cat.ownerName}
                            onSelect={onSelectCategory}
                            className={cardClass}
                        />
                    ))}
                </div>
            )}

            {onNavigateBudget && (
                <div className="flex justify-end">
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
            <div className="mt-3 flex gap-2 sm:gap-3">
                {Array.from({ length: ROW_FIT }, (_, i) => (
                    <Skeleton key={i} className="h-20 flex-1 rounded-2xl" />
                ))}
            </div>
        </div>
    );
}
