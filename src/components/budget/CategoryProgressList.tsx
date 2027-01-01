/**
 * CategoryProgressList Component
 * One group of budget categories as compact rows in a single card:
 * - Spendable: sticker, name over a slim meter with "spent / budget" below,
 *   and what's left (or over)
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
import { formatLeft, formatSGDEstimate } from "../../lib/currency";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { feedback } from "../../lib/delight/feedback";
import { TruncatedText } from "../ui/TruncatedText";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { MeterBar } from "../ui/MeterBar";
import { SpentOfBudget } from "../ui/SpentOfBudget";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import type { MonthlyBudgetCategoryDetail } from "../../types/finance";
import { StickerChip } from "../ui/stickers/StickerChip";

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
                    const needsAttention =
                        isOver &&
                        (view.isBuffer || !absorption.hasBuffer || isUncovered);
                    return {
                        detail,
                        view,
                        allocated,
                        actual,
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
                {rows.map(({ detail, view, allocated, actual, isAlert }) => {
                    const id = idOf(detail);
                    const name = detail.category?.name || "Category";
                    const memberId = detail.category?.member_id;
                    const icon = detail.category?.icon;
                    const isSpendable = isSpendableCategory(
                        detail.category ?? detail.category_id,
                    );
                    const left = formatLeft(view?.remaining ?? 0);

                    return (
                        <li
                            key={detail.id || id}
                            data-testid={`budget-row-${id}`}
                            className={`relative flex min-h-16 items-center gap-3 px-4 py-3 transition-colors ${
                                onCategoryClick
                                    ? "hover:bg-(--bg-cream)/60"
                                    : ""
                            }`}
                        >
                            <StickerChip
                                icon={getCategoryIconComponent(icon)}
                                tint={detail.category?.color}
                                data-testid="category-tile"
                            />
                            <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-1.5">
                                    {onCategoryClick ? (
                                        <button
                                            type="button"
                                            aria-haspopup="dialog"
                                            onClick={() => {
                                                feedback.routine("open");
                                                onCategoryClick(id);
                                            }}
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
                                    <>
                                        <MeterBar
                                            size="sm"
                                            value={view?.meterValue ?? 0}
                                            max={allocated}
                                            className="mt-1.5"
                                            aria-label={`${name} spending progress`}
                                        />
                                        <SpentOfBudget
                                            spent={view?.meterValue ?? actual}
                                            budget={allocated}
                                            className="mt-1"
                                        />
                                    </>
                                )}
                            </div>
                            <span
                                data-testid="budget-figure"
                                className={`shrink-0 text-right text-sm font-bold ${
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
                                        <CurrencyText formatted={left.figure} />{" "}
                                        <span className="block text-xs font-medium text-(--text-muted)">
                                            {left.word}
                                        </span>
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
