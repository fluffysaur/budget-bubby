/**
 * CumulativeSurplusCard Component
 * Visualizes the spendable surplus / deficit across recent months.
 *
 * Key Business Rules (see `calculateCumulativeSurplus`):
 * - Per-month cap from that month's stored budget rows (read-only history)
 * - Spent = spendable expenses + spendable and uncategorized recurring items
 * - Goal-funded expenses (`goal_id !== null`) are excluded
 * - Only tracked months (budget row + at least one expense) count
 * - Displays:
 *   1. The current month in progress ("{Mon} Left"), or the selected past month's result
 *   2. Banked: completed tracked months in the 6-month window ending at the selected month
 *   3. A grid + sparkline of those completed tracked months
 */

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { formatSGD } from "../../lib/currency";
import {
    getCurrentMonth,
    formatShortMonth,
    getPastMonthsList,
    MONTH_NAMES_SHORT,
} from "../../lib/dateUtils";
import { calculateCumulativeSurplus } from "../../lib/financialFormulas";
import {
    useBudgetHistoryQuery,
    useRecurringItemsQuery,
} from "../../hooks/finance/budget";
import { useCategoriesQuery } from "../../hooks/finance/categories";
import { useAllExpensesQuery } from "../../hooks/finance/expenses";
import { Sparkline } from "../ui/Sparkline";
import { Skeleton, SkeletonGroup } from "../ui/Skeleton";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { Button } from "../ui/Button";
import type {
    CumulativeSurplusSummary,
    MonthlySurplusPoint,
    Perspective,
} from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { useMoneyMask } from "../../hooks/useMoneyMask";

export interface CumulativeSurplusCardProps {
    selectedMonth?: string;
    memberId?: string;
    perspective?: Perspective;
    /** Precomputed summary (skips fetching). */
    summary?: CumulativeSurplusSummary;
    className?: string;
}

/** "2026-10" -> "Oct" */
const monthName = (month: string) =>
    MONTH_NAMES_SHORT[Number(month.slice(5, 7)) - 1] ?? month;

export function CumulativeSurplusCard({
    summary,
    ...props
}: CumulativeSurplusCardProps) {
    if (summary) {
        return (
            <CumulativeSurplusView
                summary={summary}
                selectedMonth={props.selectedMonth ?? getCurrentMonth()}
                className={props.className}
            />
        );
    }
    return <CumulativeSurplusData {...props} />;
}

/** Loads live data via TanStack Query, so the card follows expense/budget updates. */
function CumulativeSurplusData({
    selectedMonth = getCurrentMonth(),
    memberId,
    perspective = "household",
    className = "",
}: Omit<CumulativeSurplusCardProps, "summary">) {
    const monthsRange = useMemo(
        () => getPastMonthsList(selectedMonth, 6),
        [selectedMonth],
    );
    const expensesQ = useAllExpensesQuery();
    const categoriesQ = useCategoriesQuery();
    const recurringQ = useRecurringItemsQuery();
    const historyQ = useBudgetHistoryQuery(monthsRange);

    const queries = [expensesQ, categoriesQ, recurringQ, historyQ];
    const failed = queries.find((q) => q.isError);
    const loading = queries.some((q) => q.isPending);

    const summary = useMemo(
        () =>
            calculateCumulativeSurplus({
                months: monthsRange,
                currentMonth: getCurrentMonth(),
                history: historyQ.data ?? [],
                expenses: expensesQ.data ?? [],
                categories: categoriesQ.data ?? [],
                recurringItems: recurringQ.data ?? [],
                memberId,
                perspective,
            }),
        [
            monthsRange,
            historyQ.data,
            expensesQ.data,
            categoriesQ.data,
            recurringQ.data,
            memberId,
            perspective,
        ],
    );

    if (failed) {
        return (
            <div data-testid="cumulative-surplus-card" className={className}>
                <QueryErrorAlert
                    title="Couldn't load surplus"
                    error={failed.error}
                    onRetry={() => {
                        for (const q of queries) if (q.isError) q.refetch();
                    }}
                />
            </div>
        );
    }

    if (loading) {
        return (
            <SkeletonGroup
                label="Loading surplus"
                data-testid="cumulative-surplus-card"
                className={className}
            >
                <div className="grid grid-cols-2 gap-3">
                    <Skeleton className="h-16 w-full rounded-2xl" />
                    <Skeleton className="h-16 w-full rounded-2xl" />
                </div>
                <Skeleton className="mt-4 h-20 w-full rounded-xl" />
            </SkeletonGroup>
        );
    }

    return (
        <CumulativeSurplusView
            summary={summary}
            selectedMonth={selectedMonth}
            className={className}
        />
    );
}

function CumulativeSurplusView({
    summary,
    selectedMonth,
    className = "",
}: {
    summary: CumulativeSurplusSummary;
    selectedMonth: string;
    className?: string;
}) {
    const mask = useMoneyMask();

    // Current month in progress, else the selected past month's result (if tracked)
    const featured: { point: MonthlySurplusPoint; label: string } | null =
        summary.inProgress
            ? {
                  point: summary.inProgress,
                  label: `${monthName(summary.inProgress.month)} Left`,
              }
            : (() => {
                  const point = summary.monthlyHistory.find(
                      (h) => h.month === selectedMonth,
                  );
                  return point
                      ? {
                            point,
                            label: `${monthName(point.month)} Result`,
                        }
                      : null;
              })();
    const featuredDelta = featured?.point.delta ?? 0;
    const isFeaturedPositive = featuredDelta >= 0;

    const hasHistory = summary.monthlyHistory.length > 0;
    const totalBanked = summary.cumulativeSurplus;
    const isBankedPositive = totalBanked >= 0;

    return (
        <div
            data-testid="cumulative-surplus-card"
            className={`space-y-4 ${className}`.trim()}
        >
            {(featured || hasHistory) && (
                <div
                    className={`grid gap-3 ${featured && hasHistory ? "grid-cols-2" : "grid-cols-1"}`}
                >
                    {featured && (
                        <div
                            data-testid="current-month-surplus-badge"
                            className={`min-w-0 rounded-2xl p-3.5 text-(--text-ink) ${
                                isFeaturedPositive
                                    ? "bg-(--pastel-mint-light)"
                                    : "bg-(--pastel-coral-light)"
                            }`}
                        >
                            <span className="block text-xs font-bold text-(--text-muted)">
                                {featured.label}
                            </span>
                            <CurrencyText
                                formatted={`${isFeaturedPositive ? "+" : "-"}${formatSGD(Math.abs(featuredDelta))}`}
                                className="mt-0.5 block text-lg font-bold wrap-break-word"
                            />
                        </div>
                    )}

                    {hasHistory && (
                        <div
                            data-testid="total-banked-surplus-badge"
                            className="min-w-0 rounded-2xl bg-(--pastel-butter-light) p-3.5 text-(--text-ink)"
                        >
                            <span className="block text-xs font-bold text-(--text-muted)">
                                Banked
                            </span>
                            <CurrencyText
                                formatted={`${isBankedPositive ? "+" : "-"}${formatSGD(Math.abs(totalBanked))}`}
                                className="mt-0.5 block text-lg font-bold wrap-break-word"
                            />
                        </div>
                    )}
                </div>
            )}

            {!hasHistory && (
                <EmptyStateCard
                    compact
                    title="No History"
                    description="Surplus banks after your first full tracked month."
                    action={
                        <Button
                            variant="primary"
                            size="sm"
                            leftIcon={<Plus className="h-4 w-4 stroke-3" />}
                            onClick={() =>
                                window.dispatchEvent(new Event("openQuickAdd"))
                            }
                        >
                            Log Spend
                        </Button>
                    }
                />
            )}

            {/* Visual Rollover History */}
            {hasHistory && (
                <div className="pt-1">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-bold text-(--text-ink)">
                            Last 6 Months
                        </h3>
                        <Sparkline
                            data={summary.monthlyHistory.map(
                                (p) => p.cumulative,
                            )}
                            tone={isBankedPositive ? "ok" : "over"}
                            width={96}
                            height={24}
                            aria-label="Surplus trend"
                        />
                    </div>
                    <ul className="mt-1 divide-y divide-(--border-subtle)">
                        {summary.monthlyHistory.map((point) => {
                            const isPos = point.delta >= 0;
                            return (
                                <li
                                    key={point.month}
                                    className="flex min-h-11 items-center gap-2 py-2 text-sm"
                                >
                                    <span
                                        className={
                                            point.month === selectedMonth
                                                ? "font-bold text-(--text-ink)"
                                                : "text-(--text-muted)"
                                        }
                                    >
                                        {formatShortMonth(point.month)}
                                    </span>
                                    {point.goalSpent > 0 && (
                                        <span
                                            title={mask(
                                                `Goal-funded spending of ${formatSGD(point.goalSpent)} safely excluded`,
                                            )}
                                            className="rounded-full bg-(--pastel-lilac-light) px-2 py-0.5 text-2xs font-bold text-(--text-ink)"
                                        >
                                            Goal
                                        </span>
                                    )}
                                    <CurrencyText
                                        formatted={`${isPos ? "+" : "-"}${formatSGD(Math.abs(point.delta))}`}
                                        className={`ml-auto shrink-0 font-bold ${
                                            isPos
                                                ? "text-(--tone-ok-text)"
                                                : "text-(--tone-over-text)"
                                        }`}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}

            <p className="text-xs text-(--text-muted)">
                Banks completed months you tracked. Recurring bills count;
                goal-funded spends don&apos;t.
            </p>
        </div>
    );
}

export default CumulativeSurplusCard;
