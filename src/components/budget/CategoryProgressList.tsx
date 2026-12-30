/**
 * CategoryProgressList Component
 * One group of budget categories as compact rows in a single card:
 * - Spendable: icon tile, name over a slim meter, and what's left (or over);
 *   the cap is in the sheet a row opens
 * - Set aside: the allocated amount
 * - Categories over cap and not fully covered by Buffer listed first
 * Tapping a row opens its details and amount (AllocationSheet).
 */

import { createElement, useMemo } from "react";
import { ChevronRight, HelpCircle } from "lucide-react";
import {
    computeSpendableCategoryViews,
    isSpendableCategory,
} from "../../lib/financialFormulas";
import { formatSGDEstimate } from "../../lib/currency";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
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

/** Soft wash behind each preset icon. */
const ICON_WASH: Record<string, string> = {
    utensils: "bg-(--wash-food)",
    coffee: "bg-(--wash-food)",
    home: "bg-(--wash-groceries)",
    shield: "bg-(--wash-groceries)",
    "piggy-bank": "bg-(--wash-groceries)",
    "trending-up": "bg-(--wash-groceries)",
    car: "bg-(--wash-transport)",
    plane: "bg-(--wash-transport)",
    wifi: "bg-(--wash-transport)",
    sparkles: "bg-(--wash-fun)",
    gift: "bg-(--wash-fun)",
    heart: "bg-(--wash-fun)",
    "shopping-bag": "bg-(--wash-fun)",
};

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
                    const needsAttention =
                        isOver &&
                        (view.isBuffer ||
                            !absorption.hasBuffer ||
                            isUncovered);
                    return {
                        detail,
                        view,
                        allocated,
                        needsAttention,
                        // An overspend Buffer covers stays in ink, as on Home
                        isAlert:
                            needsAttention ||
                            (Boolean(view?.isBuffer) && absorption.isDepleted),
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
                    const icon = detail.category?.icon;
                    const isSpendable = isSpendableCategory(
                        detail.category ?? detail.category_id,
                    );
                    const remaining = view?.remaining ?? 0;

                    return (
                        <li
                            key={detail.id || id}
                            data-testid={`budget-row-${id}`}
                            className={`relative flex min-h-16 items-center gap-3 px-3.5 py-2.5 transition-colors ${
                                onCategoryClick
                                    ? "hover:bg-(--bg-cream)/60"
                                    : ""
                            }`}
                        >
                            <span
                                aria-hidden="true"
                                data-testid="category-tile"
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-(--text-ink) ${
                                    ICON_WASH[icon ?? ""] ?? "bg-(--wash-bills)"
                                }`}
                            >
                                {createElement(getCategoryIconComponent(icon), {
                                    className: "h-5 w-5",
                                })}
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-1.5">
                                    {onCategoryClick ? (
                                        <button
                                            type="button"
                                            aria-haspopup="dialog"
                                            onClick={() => onCategoryClick(id)}
                                            // Covers the row, so all of it is tappable
                                            className="min-w-0 cursor-pointer truncate text-left text-sm font-semibold text-(--text-ink) after:absolute after:inset-0 after:z-10 after:content-['']"
                                        >
                                            {name}
                                        </button>
                                    ) : (
                                        <TruncatedText
                                            text={name}
                                            className="text-sm font-semibold text-(--text-ink)"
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
                                {isSpendable && (
                                    <MeterBar
                                        size="sm"
                                        value={view?.meterValue ?? 0}
                                        max={allocated}
                                        className="mt-1.5"
                                        aria-label={`${name} spending progress`}
                                    />
                                )}
                            </div>
                            <span
                                data-testid="budget-figure"
                                className={`shrink-0 text-sm font-bold ${
                                    isAlert
                                        ? "text-(--tone-over-text)"
                                        : "text-(--text-ink)"
                                }`}
                            >
                                {!isSpendable ? (
                                    <CurrencyText
                                        formatted={formatSGDEstimate(allocated)}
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
                                    className="h-4 w-4 shrink-0 text-(--text-faint)"
                                />
                            )}
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}

export default CategoryProgressList;
