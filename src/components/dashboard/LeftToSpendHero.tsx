import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Card, MeterBar, TooltipPopover } from "../ui";
import { CurrencyText } from "../ui/CurrencyText";
import { CategoryMeterCard } from "./CategoryMeterCard";
import { formatSGD } from "../../lib/currency";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import type { SpendableCategoryStatus } from "../../lib/financialFormulas";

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

export interface LeftToSpendHeroProps {
    summary: SpendableSummary;
    onNavigateBudget?: () => void;
}

export const LeftToSpendHero = React.memo(function LeftToSpendHero({
    summary,
    onNavigateBudget,
}: LeftToSpendHeroProps) {
    const [showAllCategories, setShowAllCategories] = useState(false);
    const mask = useMoneyMask();
    const isOverspent = summary.totalRemaining < 0;
    const heroLabel = isOverspent ? "Over Cap" : "Left to Spend";
    const heroTooltip = isOverspent
        ? `${formatSGD(Math.abs(summary.totalRemaining))} over ${formatSGD(summary.totalAllocated)} spendable — can be offset by saving in past or future months.`
        : `Spendable budget of ${formatSGD(summary.totalAllocated)} minus ${formatSGD(summary.totalSpent)} spent.`;

    const displayedCategories = showAllCategories
        ? summary.categories
        : summary.categories.slice(0, 4);
    const hasMore = summary.categories.length > 4;

    return (
        <Card role="region" aria-label="Left to Spend" padding="lg">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                            {heroLabel}
                        </span>
                        <TooltipPopover
                            title={heroLabel}
                            ariaLabel={`${heroLabel} info`}
                            align="left"
                        >
                            {mask(heroTooltip)}
                        </TooltipPopover>
                    </div>
                    <div
                        data-testid="left-to-spend-amount"
                        className={`mt-1 ${
                            isOverspent
                                ? "text-(--accent-coral-ink) dark:text-rose-400"
                                : "text-(--text-ink)"
                        }`}
                    >
                        <CurrencyText
                            amount={
                                isOverspent
                                    ? Math.abs(summary.totalRemaining)
                                    : summary.totalRemaining
                            }
                            size="hero"
                            animate
                        />
                    </div>
                    <span className="mt-1 block text-xs font-semibold text-(--text-muted) font-mono-num">
                        <CurrencyText amount={summary.totalSpent} /> of{" "}
                        <CurrencyText amount={summary.totalAllocated} /> spent
                    </span>
                </div>
            </div>

            {/* Overall progress meter */}
            <div className="mt-3">
                <MeterBar
                    value={summary.totalSpent}
                    max={summary.totalAllocated}
                    size="md"
                    aria-label="Spendable budget progress"
                />
            </div>

            {/* Per-category meters */}
            {summary.categories.length > 0 && (
                <div className="mt-4">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {displayedCategories.map((cat) => (
                            <CategoryMeterCard
                                key={cat.id}
                                name={cat.name}
                                color={cat.color}
                                remaining={cat.remaining}
                                pct={cat.pct}
                                status={cat.status}
                                ownerName={cat.ownerName}
                            />
                        ))}
                    </div>
                    {hasMore && (
                        <div className="mt-2 text-center">
                            <button
                                type="button"
                                onClick={() =>
                                    setShowAllCategories((prev) => !prev)
                                }
                                className="text-xs font-bold text-(--text-muted) hover:text-(--text-ink) py-1 px-3 rounded-lg hover:bg-(--bg-cream) cursor-pointer transition-colors"
                            >
                                {showAllCategories
                                    ? "Show Less"
                                    : `+${summary.categories.length - 4} More`}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {onNavigateBudget && (
                <button
                    type="button"
                    onClick={onNavigateBudget}
                    className="mt-3 flex min-h-11 w-full items-center justify-between gap-2 border-t-2 border-(--border-subtle) pt-1 text-xs font-bold text-(--text-muted) hover:text-(--text-ink) transition-colors cursor-pointer"
                >
                    <span>View Budget</span>
                    <ChevronRight
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                    />
                </button>
            )}
        </Card>
    );
});
LeftToSpendHero.displayName = "LeftToSpendHero";

export default LeftToSpendHero;
