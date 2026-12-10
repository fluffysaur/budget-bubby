/**
 * Whether last month left unspent household surplus, for the monthly
 * "Sweep the surplus" quest. Shares the Expenses page queries and formula,
 * from the household perspective, so both agree on the amount.
 */

import { useMemo } from "react";
import {
    useBudgetHistoryQuery,
    useRecurringItemsQuery,
} from "./finance/budget";
import { useCategoriesQuery } from "./finance/categories";
import { useExpensesQuery } from "./finance/expenses";
import { useOptionalHousehold } from "../context/HouseholdContext";
import { addMonths } from "../lib/dateUtils";
import { detectUnspentMonthEndSurplus } from "../lib/financialFormulas";
import type { ExpenseFilter } from "../types/finance";

export interface MonthEndSurplusState {
    pending: boolean;
    /** Every input query has loaded or failed, so `pending` is final. */
    settled: boolean;
}

export function useMonthEndSurplus(currentMonth: string): MonthEndSurplusState {
    const household = useOptionalHousehold();
    const memberCount = household?.members?.length ?? 0;
    const lastMonth = useMemo(
        () => addMonths(currentMonth, -1),
        [currentMonth],
    );
    // Read-only: never auto-creates an empty past budget for the sweep check
    const lastMonthList = useMemo(() => [lastMonth], [lastMonth]);
    const lastMonthFilter = useMemo<ExpenseFilter>(
        () => ({ month: lastMonth }),
        [lastMonth],
    );

    const {
        data: expenses,
        isSuccess: expensesReady,
        isPending: expensesPending,
    } = useExpensesQuery(lastMonthFilter);
    const {
        data: categories,
        isSuccess: categoriesReady,
        isPending: categoriesPending,
    } = useCategoriesQuery();
    const {
        data: recurringItems,
        isSuccess: recurringReady,
        isPending: recurringPending,
    } = useRecurringItemsQuery();
    const {
        data: history,
        isSuccess: historyReady,
        isPending: historyPending,
    } = useBudgetHistoryQuery(lastMonthList);

    const pending = useMemo(
        () =>
            detectUnspentMonthEndSurplus({
                currentMonth,
                lastMonth,
                perspective: "household",
                expenses,
                categories,
                recurringItems,
                history,
                queriesReady:
                    expensesReady &&
                    categoriesReady &&
                    recurringReady &&
                    historyReady &&
                    memberCount > 0,
            }).hasUnspentSurplus,
        [
            currentMonth,
            lastMonth,
            expenses,
            categories,
            recurringItems,
            history,
            expensesReady,
            categoriesReady,
            recurringReady,
            historyReady,
            memberCount,
        ],
    );
    const settled =
        !expensesPending &&
        !categoriesPending &&
        !recurringPending &&
        !historyPending;
    return { pending, settled };
}
