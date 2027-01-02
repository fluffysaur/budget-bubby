/**
 * What archiving a category would do for a member, for the confirm step:
 * the month it starts, and which recurring items need another category.
 */

import { useMemo } from "react";
import {
    planCategoryArchive,
    type CategoryArchivePlan,
} from "../lib/categoryArchivePlan";
import { useMonthlyBudgetQuery, useRecurringItemsQuery } from "./finance/budget";
import { useCategoriesQuery } from "./finance/categories";
import { useExpensesQuery } from "./finance/expenses";
import { useCurrentMonth } from "./useCurrentMonth";

/** Null until everything it depends on has loaded, or without a category. */
export function useCategoryArchivePlan(
    categoryId: string | null,
    memberId: string | undefined,
): CategoryArchivePlan | null {
    const currentMonth = useCurrentMonth();
    const enabled = Boolean(categoryId && memberId);
    const filter = useMemo(() => ({ month: currentMonth }), [currentMonth]);
    const { data: categories } = useCategoriesQuery({ enabled });
    const expenses = useExpensesQuery(filter, { enabled });
    const { data: recurringItems } = useRecurringItemsQuery({ enabled });
    const budget = useMonthlyBudgetQuery(enabled ? currentMonth : "", memberId);

    return useMemo(() => {
        // The last month's figures stand in while a new month loads
        const isStale = expenses.isPlaceholderData || budget.isPlaceholderData;
        if (
            !categoryId ||
            !memberId ||
            isStale ||
            !categories ||
            !expenses.data ||
            !recurringItems ||
            !budget.data
        ) {
            return null;
        }
        return planCategoryArchive({
            categoryId,
            memberId,
            categories,
            expenses: expenses.data,
            recurringItems,
            isMonthLocked: budget.data.budget.is_locked,
            currentMonth,
        });
    }, [
        categoryId,
        memberId,
        categories,
        expenses.data,
        expenses.isPlaceholderData,
        recurringItems,
        budget.data,
        budget.isPlaceholderData,
        currentMonth,
    ]);
}
