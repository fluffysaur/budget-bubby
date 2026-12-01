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
import {
    TrendingUp,
    TrendingDown,
    PiggyBank,
    Sparkles,
    Calendar,
    Plus,
} from "lucide-react";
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
import { TooltipPopover } from "../ui/TooltipPopover";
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

const CARD_CLASS =
    "rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-4 sm:p-5 shadow-cute";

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
            <div
                data-testid="cumulative-surplus-card"
                className={`${CARD_CLASS} ${className}`}
            >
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
                className={`${CARD_CLASS} ${className}`}
            >
                <div className="flex items-center gap-2.5">
                    <Skeleton className="h-8 w-8 rounded-xl shrink-0" />
                    <Skeleton className="h-4 w-36" />
                </div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Skeleton className="h-16 w-full rounded-xl" />
                    <Skeleton className="h-16 w-full rounded-xl" />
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
            className={`${CARD_CLASS} transition-colors space-y-4 ${className}`}
        >
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-(--border-ink) bg-(--pastel-lilac-light) text-(--text-ink) shadow-cute-sm">
                        <PiggyBank className="h-4 w-4" />
                    </div>
                    <div className="flex items-center gap-1.5">
                        <h3 className="font-display font-black text-sm sm:text-base text-(--text-ink)">
                            Surplus
                        </h3>
                        <TooltipPopover
                            title="Rollover"
                            ariaLabel="Surplus info"
                            align="left"
                        >
                            Banks completed months you tracked. Recurring bills
                            count; goal-funded spends don&apos;t.
                        </TooltipPopover>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-(--border-ink) bg-(--bg-canvas) text-(--text-ink) shadow-cute-sm">
                        <Calendar className="h-3.5 w-3.5 text-(--text-muted)" />
                        <span>{formatShortMonth(selectedMonth)}</span>
                    </div>
                </div>
            </div>

            {(featured || hasHistory) && (
                <div
                    className={`grid grid-cols-1 gap-3.5 ${featured && hasHistory ? "sm:grid-cols-2" : ""}`}
                >
                    {featured && (
                        <div
                            data-testid="current-month-surplus-badge"
                            className={`p-4 rounded-xl border-2 border-(--border-ink) shadow-cute-sm flex items-center justify-between gap-3 ${
                                isFeaturedPositive
                                    ? "bg-(--pastel-mint-light) text-(--text-ink)"
                                    : "bg-(--pastel-coral-light) text-(--text-ink)"
                            }`}
                        >
                            <div className="min-w-0">
                                <span className="block text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                                    {featured.label}
                                </span>
                                <div className="font-mono-num text-xl font-black tracking-tight mt-0.5">
                                    {isFeaturedPositive ? "+" : "-"}
                                    <CurrencyText
                                        amount={Math.abs(featuredDelta)}
                                    />
                                </div>
                            </div>

                            <div
                                className={`shrink-0 p-2.5 rounded-xl border border-(--border-ink) shadow-cute-sm ${
                                    isFeaturedPositive
                                        ? "bg-(--pastel-mint) text-emerald-900"
                                        : "bg-(--pastel-coral) text-white"
                                }`}
                            >
                                {isFeaturedPositive ? (
                                    <TrendingUp
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                    />
                                ) : (
                                    <TrendingDown
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {hasHistory && (
                        <div
                            data-testid="total-banked-surplus-badge"
                            className="p-4 rounded-xl border-2 border-(--border-ink) shadow-cute-sm bg-(--pastel-butter-light) text-(--text-ink) flex items-center justify-between gap-3"
                        >
                            <div className="min-w-0">
                                <span className="block text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                                    Banked
                                </span>
                                <div className="font-mono-num text-xl font-black tracking-tight mt-0.5">
                                    {isBankedPositive ? "+" : "-"}
                                    <CurrencyText
                                        amount={Math.abs(totalBanked)}
                                    />
                                </div>
                            </div>

                            <div className="shrink-0 p-2.5 rounded-xl border border-(--border-ink) shadow-cute-sm bg-(--pastel-butter) text-(--text-on-pastel)">
                                <Sparkles className="h-5 w-5" />
                            </div>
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
                <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                            Last 6 Months
                        </span>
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

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        {summary.monthlyHistory.map((point) => {
                            const isPos = point.delta >= 0;
                            const isSelected = point.month === selectedMonth;

                            return (
                                <div
                                    key={point.month}
                                    className={`min-w-0 overflow-hidden p-2.5 sm:p-3 rounded-xl border-2 flex flex-col justify-between transition-colors ${
                                        isSelected
                                            ? "border-(--border-ink) bg-(--pastel-butter-light) shadow-cute-sm"
                                            : "border-(--border-subtle) bg-(--bg-canvas)"
                                    }`}
                                >
                                    <div>
                                        <div className="flex items-center justify-between text-xs font-bold text-(--text-ink)">
                                            <span>
                                                {formatShortMonth(point.month)}
                                            </span>
                                            {point.goalSpent > 0 && (
                                                <span
                                                    title={mask(
                                                        `Goal-funded spending of ${formatSGD(point.goalSpent)} safely excluded`,
                                                    )}
                                                    className="text-2xs px-1 py-0.2 rounded bg-(--pastel-lilac-light) text-(--text-ink) border border-(--border-ink) font-bold"
                                                >
                                                    Goal
                                                </span>
                                            )}
                                        </div>

                                        <div
                                            className={`mt-1.5 ${
                                                isPos
                                                    ? "text-emerald-700 dark:text-emerald-400"
                                                    : "text-rose-600 dark:text-rose-400"
                                            }`}
                                        >
                                            <CurrencyText
                                                formatted={`${isPos ? "+" : "-"}${formatSGD(Math.abs(point.delta))}`}
                                                size="md"
                                                className="block truncate font-black"
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

export default CumulativeSurplusCard;
