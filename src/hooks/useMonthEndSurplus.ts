/**
 * Whether last month left unspent surplus, for the "Sweep the surplus" quest
 * (household view) and the Home alert (the view on screen). Read-only queries.
 * Banking a month remembers it on this device, which hides the Home alert.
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

const SWEPT_MONTH_KEY = "budget_bubby_dismissed_sweep";

/** The last month already banked on this device. */
export function readSweptMonth(): string | null {
    try {
        return localStorage.getItem(SWEPT_MONTH_KEY);
    } catch {
        return null;
    }
}

export function writeSweptMonth(month: string): void {
    try {
        localStorage.setItem(SWEPT_MONTH_KEY, month);
    } catch {
        // Ignore storage errors in restricted contexts
    }
}

export interface MonthEndSurplusState {
    pending: boolean;
    /** Every input query has loaded or failed, so `pending` is final. */
    settled: boolean;
    lastMonth: string;
    /** 0 unless `pending`. */
    surplusAmount: number;
}

export function useMonthEndSurplus(
    currentMonth: string,
    view: { perspective?: string; memberId?: string } = {},
): MonthEndSurplusState {
    const { perspective = "household", memberId } = view;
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
        // The month before's rows must never count for this one
        isPlaceholderData: expensesStale,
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

    const info = useMemo(
        () =>
            detectUnspentMonthEndSurplus({
                currentMonth,
                lastMonth,
                memberId,
                perspective,
                expenses,
                categories,
                recurringItems,
                history,
                queriesReady:
                    expensesReady &&
                    !expensesStale &&
                    categoriesReady &&
                    recurringReady &&
                    historyReady &&
                    memberCount > 0,
            }),
        [
            currentMonth,
            lastMonth,
            memberId,
            perspective,
            expenses,
            categories,
            recurringItems,
            history,
            expensesReady,
            expensesStale,
            categoriesReady,
            recurringReady,
            historyReady,
            memberCount,
        ],
    );
    const settled =
        !expensesPending &&
        !expensesStale &&
        !categoriesPending &&
        !recurringPending &&
        !historyPending;
    return {
        pending: info.hasUnspentSurplus,
        settled,
        lastMonth,
        surplusAmount: info.hasUnspentSurplus ? info.surplusAmount : 0,
    };
}
