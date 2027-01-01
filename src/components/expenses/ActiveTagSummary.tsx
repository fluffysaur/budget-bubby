/**
 * ActiveTagSummary: headline for a tag-filtered ledger. Total, count and date
 * scope, then one category bar with an Amounts toggle for each category's spend.
 */

import { useMemo, useState } from "react";
import { m } from "motion/react";
import { ChevronDown } from "lucide-react";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { StackedBar } from "../ui/StackedBar";
import { getMemberExpenseShare } from "../../lib/financialFormulas";
import { getFadeRise } from "../../lib/motion";
import { splitSpendByCategory } from "../../lib/spendTags";
import type { Category, Expense } from "../../types/finance";

export interface ActiveTagSummaryProps {
    /** The ledger's filtered list (all pages), so the figures always match it. */
    expenses: Expense[];
    categories?: Category[];
    /** Personal view: count this member's share, under their category. */
    memberId?: string | null;
    scopeLabel?: string;
    className?: string;
}

const EMPTY_CATEGORIES: Category[] = [];

export function ActiveTagSummary({
    expenses,
    categories = EMPTY_CATEGORIES,
    memberId,
    scopeLabel = "All time",
    className = "",
}: ActiveTagSummaryProps) {
    const [showAmounts, setShowAmounts] = useState(false);
    const total = useMemo(
        () =>
            Math.round(
                expenses.reduce(
                    (sum, e) =>
                        sum +
                        getMemberExpenseShare(
                            e,
                            memberId ?? undefined,
                            memberId ?? "household",
                        ),
                    0,
                ) * 100,
            ) / 100,
        [expenses, memberId],
    );
    const slices = useMemo(
        () => splitSpendByCategory(expenses, categories, memberId),
        [expenses, categories, memberId],
    );

    // The ledger's own empty state covers a filter with no matches
    if (expenses.length === 0) return null;

    return (
        <m.div
            {...getFadeRise()}
            data-testid="active-tag-summary"
            className={`@container border-b border-(--border-subtle) bg-(--selected-light)/60 px-3 py-3 sm:px-4 ${className}`}
        >
            <div className="grid gap-1 @xl:grid-cols-[auto_minmax(0,1fr)] @xl:items-center @xl:gap-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 @xl:flex-col @xl:items-start">
                    <CurrencyText
                        amount={total}
                        size="lg"
                        tone="default"
                        autoShrink={false}
                    />
                    <MetaList
                        className="text-xs font-medium text-(--text-muted)"
                        items={[
                            `${expenses.length} ${expenses.length === 1 ? "expense" : "expenses"}`,
                            scopeLabel,
                        ]}
                    />
                </div>
                {slices.length > 0 && (
                    <div className="relative flex min-h-11 min-w-0 flex-col justify-center gap-2">
                        <StackedBar
                            ariaLabel="Spend by category"
                            segments={slices.map((slice) => ({
                                id: slice.id,
                                label: slice.name,
                                value: slice.amount,
                                fill: slice.color,
                                // Names only: amounts stay behind privacy mode
                                tooltip: slice.name,
                            }))}
                        />
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <ul className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-(--text-ink)">
                                {slices.map((slice) => (
                                    <li
                                        key={slice.id}
                                        className="flex min-w-0 items-center gap-1.5"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="h-2 w-2 shrink-0 rounded-full"
                                            style={{
                                                backgroundColor: slice.color,
                                            }}
                                        />
                                        <span className="min-w-0 wrap-break-word">
                                            {slice.name}
                                        </span>
                                        {showAmounts && (
                                            <CurrencyText
                                                amount={slice.amount}
                                                className="shrink-0"
                                            />
                                        )}
                                    </li>
                                ))}
                            </ul>
                            {/* Its ::after stretches the tap target over the bar and legend */}
                            <button
                                type="button"
                                aria-pressed={showAmounts}
                                aria-label="Show category amounts"
                                onClick={() =>
                                    setShowAmounts((shown) => !shown)
                                }
                                className="ml-auto inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-(--bg-card) px-2.5 py-1 text-xs font-bold text-(--text-ink) border border-(--border-subtle) transition-press active:scale-[0.97] after:absolute after:inset-0 after:content-[''] hover:border-(--border-field)"
                            >
                                Amounts
                                <ChevronDown
                                    aria-hidden="true"
                                    className={`h-3.5 w-3.5 transition-transform duration-(--duration-fast) ${showAmounts ? "rotate-180" : ""}`}
                                    strokeWidth={2.5}
                                />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </m.div>
    );
}

export default ActiveTagSummary;
