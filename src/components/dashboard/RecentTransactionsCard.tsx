/**
 * RecentTransactionsCard: the latest five expenses this month on Home,
 * scoped like the Expenses ledger (whole household in the Combined view,
 * otherwise the active member's own + shared expenses). Tapping a row opens
 * the same edit form as the ledger. Inbox captures are separate and never
 * listed here.
 */

import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { CategoryBadge } from "../ui/CategoryBadge";
import { CurrencyText } from "../ui/CurrencyText";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { SkeletonGroup, SkeletonListRow } from "../ui/Skeleton";
import { ExpenseFormModal } from "../expenses/ExpenseFormModal";
import { useHousehold } from "../../context/HouseholdContext";
import { useExpensesQuery } from "../../hooks/finance/expenses";
import { useCategoriesQuery } from "../../hooks/finance/categories";
import { useInvalidateFinance } from "../../hooks/finance/shared";
import { useCurrentMonth } from "../../hooks/useCurrentMonth";
import { formatDisplayDate } from "../../lib/dateUtils";
import { isExpenseVisibleForPerspective } from "../../lib/expenseFilter";
import { toSgtDateString } from "../../lib/bubby/dates";
import type { Category, Expense, ExpenseFilter } from "../../types/finance";

export const RECENT_LIMIT = 5;
const EMPTY_EXPENSES: Expense[] = [];
const EMPTY_CATEGORIES: Category[] = [];

function recency(e: Expense): string {
    return `${e.date}|${e.time ?? ""}|${e.created_at ?? ""}`;
}

export interface RecentTransactionsCardProps {
    /** Opens Spend > Expenses. */
    onSeeAll?: () => void;
    className?: string;
}

export function RecentTransactionsCard({
    onSeeAll,
    className = "",
}: RecentTransactionsCardProps) {
    const { perspective, activeMember } = useHousehold();
    const month = useCurrentMonth();
    const { invalidateExpenses } = useInvalidateFinance();
    const [editing, setEditing] = useState<Expense | null>(null);

    const memberPending = perspective !== "household" && !activeMember;
    const filter = useMemo<ExpenseFilter>(() => ({ month }), [month]);
    const { data, isPending } = useExpensesQuery(filter);
    const { data: categoriesData } = useCategoriesQuery();
    const expenses = data ?? EMPTY_EXPENSES;
    const categories = categoriesData ?? EMPTY_CATEGORIES;

    const today = toSgtDateString();
    const recent = useMemo(
        () =>
            [...expenses]
                .filter(
                    (e) =>
                        e.date <= today &&
                        isExpenseVisibleForPerspective(
                            e,
                            perspective,
                            activeMember?.id,
                        ),
                )
                .sort((a, b) => recency(b).localeCompare(recency(a)))
                .slice(0, RECENT_LIMIT),
        [expenses, perspective, activeMember?.id, today],
    );
    const categoryById = useMemo(
        () => new Map(categories.map((c) => [c.id, c])),
        [categories],
    );

    return (
        <Card
            role="region"
            aria-label="Recent"
            data-testid="recent-transactions"
            padding="none"
            className={`px-4 py-2 ${className}`}
        >
            <div className="flex min-h-11 items-center justify-between gap-3">
                <h2 className="min-w-0 truncate text-sm font-black font-display text-(--text-ink)">
                    Recent
                </h2>
                {onSeeAll && recent.length > 0 && (
                    <button
                        type="button"
                        onClick={onSeeAll}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 px-1 text-xs font-bold text-(--text-muted) hover:text-(--text-ink) transition-colors cursor-pointer"
                    >
                        <span>View All</span>
                        <ChevronRight
                            className="h-3.5 w-3.5"
                            strokeWidth={2.5}
                            aria-hidden="true"
                        />
                    </button>
                )}
            </div>

            {memberPending || (isPending && !data) ? (
                <SkeletonGroup
                    label="Loading recent"
                    data-testid="recent-skeleton"
                    className="space-y-2"
                >
                    {Array.from({ length: 3 }, (_, i) => (
                        <SkeletonListRow key={i} />
                    ))}
                </SkeletonGroup>
            ) : recent.length === 0 ? (
                <div data-testid="recent-empty">
                    <EmptyStateCard
                        compact
                        title="No Spends"
                        description="Log a spend to see it here."
                        action={
                            <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<Plus className="h-4 w-4 stroke-3" />}
                                onClick={() =>
                                    window.dispatchEvent(
                                        new Event("openQuickAdd"),
                                    )
                                }
                            >
                                Log Spend
                            </Button>
                        }
                    />
                </div>
            ) : (
                <ul className="divide-y divide-(--border-subtle)">
                    {recent.map((e) => {
                        const cat = e.category_id
                            ? categoryById.get(e.category_id)
                            : undefined;
                        return (
                            <li key={e.id}>
                                <button
                                    type="button"
                                    onClick={() => setEditing(e)}
                                    className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left cursor-pointer"
                                >
                                    <div className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-bold text-(--text-ink)">
                                            <span className="sr-only">
                                                Edit{" "}
                                            </span>
                                            {e.item}
                                        </span>
                                        <div className="mt-0.5 flex min-w-0 items-center gap-2">
                                            {(cat || e.goal_id) && (
                                                <CategoryBadge
                                                    name={
                                                        e.goal_id
                                                            ? "Goal"
                                                            : (cat?.name ??
                                                              "Category")
                                                    }
                                                    color={cat?.color}
                                                    icon={cat?.icon}
                                                    size="sm"
                                                />
                                            )}
                                            <span className="shrink-0 text-2xs font-semibold text-(--text-muted)">
                                                {formatDisplayDate(e.date)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="shrink-0 text-(--text-ink)">
                                        <CurrencyText
                                            amount={e.amount}
                                            size="md"
                                        />
                                    </div>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {editing && (
                <ExpenseFormModal
                    isOpen
                    onClose={() => setEditing(null)}
                    expense={editing}
                    onExpenseUpdated={() => {
                        invalidateExpenses();
                        setEditing(null);
                    }}
                />
            )}
        </Card>
    );
}

export default RecentTransactionsCard;
