/**
 * Keeps the payments on cached recurring items in step with optimistic
 * expense changes, so totals don't count a linked charge twice until refetch.
 */

import type { QueryClient } from "@tanstack/react-query";
import type { Expense, RecurringItem } from "../types/finance";
import { keys } from "./queryKeys";
import { applyPayment, dropPayment } from "./recurringLinks";

export function cachePayment(queryClient: QueryClient, expense: Expense): void {
    queryClient.setQueryData<RecurringItem[]>(keys.recurring.all, (old) =>
        old ? applyPayment(old, expense) : old,
    );
}

export function uncachePayment(
    queryClient: QueryClient,
    expenseId: string,
): void {
    queryClient.setQueryData<RecurringItem[]>(keys.recurring.all, (old) =>
        old ? dropPayment(old, expenseId) : old,
    );
}
