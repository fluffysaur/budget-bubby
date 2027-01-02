/**
 * One spend category, opened from its card on Home: what's left, the pace,
 * this month's running total, and links to its spends and the budget.
 */

import { useMemo } from "react";
import { useHousehold } from "../../context/HouseholdContext";
import { useRecurringItemsQuery } from "../../hooks/finance/budget";
import { useCategoriesQuery } from "../../hooks/finance/categories";
import { useExpensesQuery } from "../../hooks/finance/expenses";
import { useToday } from "../../hooks/useCurrentMonth";
import { getExpenseCategoryShares } from "../../lib/financialFormulas";
import { formatSGDEstimate } from "../../lib/currency";
import { isExpenseVisibleForPerspective } from "../../lib/expenseFilter";
import { withoutPlannedPayments } from "../../lib/recurringLinks";
import { cumulativeByDay, getMonthPace } from "../../lib/spendPace";
import { getSpendTone } from "../../lib/spendTone";
import { Button, DetailRows, DetailSheet, MeterBar, Sparkline } from "../ui";
import { CurrencyText } from "../ui/CurrencyText";
import type { SpendableCategoryItem } from "./LeftToSpendHero";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { StickerChip } from "../ui/stickers/StickerChip";

export interface CategoryDetailSheetProps {
    /** Keep the last category while closing, so the sheet doesn't empty out. */
    category: SpendableCategoryItem | null;
    isOpen: boolean;
    onClose: () => void;
    /** Budget month, 'YYYY-MM'. */
    month: string;
    onSeeSpends: (categoryId: string) => void;
    onOpenBudget: () => void;
}

function CategoryDetail({
    category,
    month,
    onSeeSpends,
    onOpenBudget,
}: {
    category: SpendableCategoryItem;
} & Pick<CategoryDetailSheetProps, "month" | "onSeeSpends" | "onOpenBudget">) {
    const { perspective, activeMember } = useHousehold();
    const today = useToday();
    const pace = getMonthPace(month, today);
    const filter = useMemo(() => ({ month }), [month]);
    const { data: expenses } = useExpensesQuery(filter);
    const { data: recurringItems } = useRecurringItemsQuery();
    const { data: categories } = useCategoriesQuery();

    const trend = useMemo(() => {
        const memberId = activeMember?.id;
        const entries = withoutPlannedPayments(expenses ?? [], recurringItems)
            .filter(
                (e) =>
                    !e.goal_id &&
                    isExpenseVisibleForPerspective(e, perspective, memberId),
            )
            .flatMap((e) =>
                getExpenseCategoryShares(
                    e,
                    categories ?? [],
                    memberId,
                    perspective,
                )
                    .filter((share) => share.categoryId === category.id)
                    .map(({ amount }) => ({ date: e.date, amount })),
            );
        return entries.length > 0 ? cumulativeByDay(entries, month, today) : [];
    }, [
        expenses,
        recurringItems,
        categories,
        perspective,
        activeMember?.id,
        category.id,
        month,
        today,
    ]);

    const isOver = category.remaining < 0;
    const perDay =
        pace && category.remaining > 0
            ? category.remaining / pace.daysLeft
            : null;

    return (
        <>
            <div>
                <CurrencyText
                    amount={Math.abs(category.remaining)}
                    size="hero"
                    className="text-(--text-ink)"
                />
                <p className="mt-0.5 text-sm font-medium text-(--text-muted)">
                    {isOver ? "Over" : "Left"}
                </p>
            </div>
            <MeterBar
                value={category.pct}
                max={100}
                marker={pace ? pace.elapsed * 100 : undefined}
                size="md"
                aria-label={`${category.name} progress`}
            />
            {category.status === "covered" && (
                <p className="text-xs font-medium text-(--text-muted)">
                    Buffer covers this.
                </p>
            )}
            {trend.length > 1 && (
                <Sparkline
                    data={trend}
                    width={320}
                    height={72}
                    tone={getSpendTone(category.pct)}
                    className="h-auto w-full"
                    aria-label={`${category.name} spending this month`}
                />
            )}
            <DetailRows
                rows={[
                    {
                        label: "Spent",
                        value: <CurrencyText amount={category.spent} />,
                    },
                    {
                        label: "Budget",
                        value: (
                            <CurrencyText
                                formatted={formatSGDEstimate(
                                    category.allocated,
                                )}
                            />
                        ),
                    },
                    ...(perDay !== null
                        ? [
                              {
                                  label: "Left per day",
                                  value: (
                                      <CurrencyText
                                          formatted={formatSGDEstimate(perDay)}
                                      />
                                  ),
                              },
                          ]
                        : []),
                ]}
            />
            <div className="grid grid-cols-2 gap-2.5">
                <Button
                    variant="secondary"
                    onClick={onOpenBudget}
                >
                    Budget
                </Button>
                <Button
                    variant="primary"
                    onClick={() => onSeeSpends(category.id)}
                >
                    See Spends
                </Button>
            </div>
        </>
    );
}

export function CategoryDetailSheet({
    category,
    isOpen,
    onClose,
    ...detail
}: CategoryDetailSheetProps) {
    if (!category) return null;
    return (
        <DetailSheet
            isOpen={isOpen}
            onClose={onClose}
            title={category.name}
            subtitle={category.ownerName}
            icon={
                <StickerChip
                    icon={getCategoryIconComponent(category.icon)}
                    tint={category.color}
                    iconClassName="h-7 w-7"
                />
            }
            iconBgColor="bg-transparent"
            data-testid="category-detail"
        >
            <CategoryDetail category={category} {...detail} />
        </DetailSheet>
    );
}

export default CategoryDetailSheet;
