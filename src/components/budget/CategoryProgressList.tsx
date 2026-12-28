/**
 * CategoryProgressList Component
 * One group of budget categories as compact rows in a single card:
 * - Spendable: what's left (or over), a meter and "of S$800"
 * - Set aside: the allocated amount
 * - Categories over cap and not fully covered by Buffer listed first
 * Tapping a row opens its details and amount (AllocationSheet).
 */

import { useMemo } from "react";
import { ChevronRight, HelpCircle } from "lucide-react";
import {
    computeSpendableCategoryViews,
    isSpendableCategory,
} from "../../lib/financialFormulas";
import { formatSGDEstimate } from "../../lib/currency";
import { TruncatedText } from "../ui/TruncatedText";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { MeterBar } from "../ui/MeterBar";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import type { MonthlyBudgetCategoryDetail } from "../../types/finance";

export interface CategoryProgressListProps {
    categories: MonthlyBudgetCategoryDetail[];
    onCategoryClick?: (categoryId: string) => void;
    className?: string;
}

const idOf = (c: MonthlyBudgetCategoryDetail) =>
    c.category_id || c.category?.id || "";

export function CategoryProgressList({
    categories = [],
    onCategoryClick,
    className = "",
}: CategoryProgressListProps) {
    const household = useOptionalHousehold();
    const members = household?.members ?? [];

    const rows = useMemo(() => {
        const { absorption, views } = computeSpendableCategoryViews(categories);
        return (
            categories
                .map((detail) => {
                    const view = views[idOf(detail)];
                    const allocated = detail.allocated_amount || 0;
                    const actual = detail.actualSpent || 0;
                    const isOver = Boolean(view) && actual > allocated;
                    const isUncovered =
                        view?.status === "uncovered" ||
                        view?.status === "partially_covered";
                    return {
                        detail,
                        view,
                        allocated,
                        needsAttention:
                            isOver &&
                            (view.isBuffer ||
                                !absorption.hasBuffer ||
                                isUncovered),
                        isAlert:
                            Boolean(view) &&
                            (view.isBuffer
                                ? absorption.isDepleted
                                : isUncovered),
                    };
                })
                // Stable sort keeps the existing order within each group
                .sort(
                    (a, b) =>
                        Number(b.needsAttention) - Number(a.needsAttention),
                )
        );
    }, [categories]);

    if (categories.length === 0) {
        return (
            <EmptyStateCard
                icon={<HelpCircle className="h-6 w-6" />}
                title="No Categories"
                description="Add budget categories to track monthly spend."
                className={className}
            />
        );
    }

    return (
        <Card padding="none" className={`overflow-hidden ${className}`.trim()}>
            <ul className="divide-y divide-(--border-subtle)">
                {rows.map(({ detail, view, allocated, isAlert }) => {
                    const id = idOf(detail);
                    const name = detail.category?.name || "Category";
                    const memberId = detail.category?.member_id;
                    const isSpendable = isSpendableCategory(
                        detail.category ?? detail.category_id,
                    );
                    const remaining = view?.remaining ?? 0;

                    return (
                        <li
                            key={detail.id || id}
                            data-testid={`budget-row-${id}`}
                            className={`relative px-3.5 py-3 transition-colors ${
                                isAlert ? "bg-(--pastel-coral-light)/50" : ""
                            } ${onCategoryClick ? "hover:bg-(--pastel-butter-light)/20" : ""}`}
                        >
                            <div className="flex items-center gap-2.5">
                                <span
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-(--border-ink)"
                                    style={{
                                        backgroundColor: detail.category?.color,
                                    }}
                                />
                                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                    {onCategoryClick ? (
                                        <button
                                            type="button"
                                            aria-haspopup="dialog"
                                            onClick={() => onCategoryClick(id)}
                                            // Covers the row, so all of it is tappable
                                            className="min-w-0 cursor-pointer truncate text-left font-display text-sm font-black text-(--text-ink) after:absolute after:inset-0 after:z-10 after:content-['']"
                                        >
                                            {name}
                                        </button>
                                    ) : (
                                        <TruncatedText
                                            text={name}
                                            className="font-display text-sm font-black text-(--text-ink)"
                                        />
                                    )}
                                    {memberId && (
                                        <Badge
                                            variant="lilac"
                                            size="sm"
                                            className="shrink-0"
                                        >
                                            {members.find(
                                                (m) => m.id === memberId,
                                            )?.display_name ?? "Personal"}
                                        </Badge>
                                    )}
                                </div>
                                <span
                                    data-testid="budget-figure"
                                    className={`shrink-0 text-sm font-bold ${
                                        isSpendable && remaining < 0
                                            ? "text-rose-600 dark:text-rose-400"
                                            : "text-(--text-ink)"
                                    }`}
                                >
                                    {!isSpendable ? (
                                        <CurrencyText
                                            formatted={formatSGDEstimate(
                                                allocated,
                                            )}
                                        />
                                    ) : (
                                        <>
                                            <CurrencyText
                                                amount={Math.abs(remaining)}
                                            />
                                            {remaining < 0 ? (
                                                " over"
                                            ) : (
                                                <span className="sr-only">
                                                    {" "}
                                                    left
                                                </span>
                                            )}
                                        </>
                                    )}
                                </span>
                                {onCategoryClick && (
                                    <ChevronRight
                                        aria-hidden="true"
                                        className="h-4 w-4 shrink-0 text-(--text-muted)"
                                    />
                                )}
                            </div>
                            {isSpendable && (
                                <div className="mt-2 flex items-center gap-2.5">
                                    <MeterBar
                                        value={view?.meterValue ?? 0}
                                        max={allocated}
                                        className="min-w-0 flex-1"
                                        aria-label={`${name} spending progress`}
                                    />
                                    <span className="shrink-0 text-xs font-semibold text-(--text-muted)">
                                        of{" "}
                                        <CurrencyText
                                            formatted={formatSGDEstimate(
                                                allocated,
                                            )}
                                        />
                                    </span>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}

export default CategoryProgressList;
