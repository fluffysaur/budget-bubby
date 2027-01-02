/**
 * Spends linked to recurring items (#508), so a charge is never counted on top
 * of the amount already planned for it.
 *
 * - Monthly subscription, bill or other: the spend replaces the planned amount
 *   of the due date it pays (see `calculateRecurringCategorySpend`).
 * - Yearly items, insurance and tax: the plan already covers the payment, so
 *   the spend adds nothing (`isPaymentPlanned`).
 */

import type {
    Expense,
    RecurringItem,
    RecurringPayment,
} from "../types/finance";
import {
    addMonths,
    clampDueDay,
    daysBetweenISO,
    formatMonth,
    getTodayDateString,
} from "./dateUtils";
import {
    getRecurringItemStatus,
    isDeductionType,
    isRecurringItemActiveInMonth,
    isRecurringItemPaidInMonth,
} from "./recurringItems";

/** True when payments of this item add nothing: its plan already counts them. */
export function isPaymentPlanned(
    item: Pick<RecurringItem, "type" | "frequency">,
): boolean {
    return item.frequency === "annually" || isDeductionType(item.type);
}

/** Checks whether an expense is a payment that adds nothing to spending. */
export function plannedPaymentCheck(
    items: readonly RecurringItem[] = [],
): (expense: Expense) => boolean {
    const planned = new Set(
        items.filter(isPaymentPlanned).map((item) => item.id),
    );
    return (expense) =>
        Boolean(expense.recurring_item_id) &&
        !expense.goal_id &&
        planned.has(expense.recurring_item_id!);
}

/** `expenses` without the payments their recurring item already counts. */
export function withoutPlannedPayments(
    expenses: Expense[],
    items: readonly RecurringItem[] = [],
): Expense[] {
    if (!expenses.some((e) => e.recurring_item_id)) return expenses;
    const isPlanned = plannedPaymentCheck(items);
    return expenses.filter((e) => !isPlanned(e));
}

/** The link columns to write, or nothing for a spend without a link. */
export function recurringLinkFields(
    input: Pick<Expense, "recurring_item_id" | "recurring_due_on">,
): Pick<Expense, "recurring_item_id" | "recurring_due_on"> {
    if (!input.recurring_item_id) return {};
    return {
        recurring_item_id: input.recurring_item_id,
        recurring_due_on: input.recurring_due_on ?? null,
    };
}

function toPayment(expense: Expense): RecurringPayment {
    return {
        expense_id: expense.id,
        due_on: expense.recurring_due_on ?? null,
        date: expense.date,
        amount: Number(expense.amount) || 0,
    };
}

/** Each item with the spends linked to it. */
export function attachPayments(
    items: RecurringItem[],
    expenses: readonly Expense[],
): RecurringItem[] {
    const byItem = new Map<string, RecurringPayment[]>();
    for (const e of expenses) {
        if (!e.recurring_item_id || e.goal_id) continue;
        const list = byItem.get(e.recurring_item_id) ?? [];
        list.push(toPayment(e));
        byItem.set(e.recurring_item_id, list);
    }
    return items.map((item) => ({
        ...item,
        payments: byItem.get(item.id) ?? [],
    }));
}

/** Cached items after an expense was removed. */
export function dropPayment(
    items: RecurringItem[],
    expenseId: string,
): RecurringItem[] {
    return items.map((item) =>
        item.payments?.some((p) => p.expense_id === expenseId)
            ? {
                  ...item,
                  payments: item.payments.filter(
                      (p) => p.expense_id !== expenseId,
                  ),
              }
            : item,
    );
}

/** Cached items after an expense was added or edited. */
export function applyPayment(
    items: RecurringItem[],
    expense: Expense,
): RecurringItem[] {
    const rest = dropPayment(items, expense.id);
    if (!expense.recurring_item_id || expense.goal_id) return rest;
    return rest.map((item) =>
        item.id === expense.recurring_item_id
            ? {
                  ...item,
                  payments: [...(item.payments ?? []), toPayment(expense)],
              }
            : item,
    );
}

/** An item's due date in `month` ('YYYY-MM'), clamped to short months. */
export function dueDateInMonth(item: RecurringItem, month: string): string {
    const [year, m] = month.split("-").map(Number);
    const day = clampDueDay(item.due_day ?? 1, year, m);
    return `${month}-${String(day).padStart(2, "0")}`;
}

/**
 * The due date a charge on `date` pays: the nearest one, so a card charged on
 * 31 Jan pays a 1 Feb bill. On a tie the earlier date wins. Null for a yearly
 * item without a payment month.
 */
export function nearestDueDate(
    item: RecurringItem,
    date: string,
): string | null {
    const month = formatMonth(date);
    let months: string[];
    if (item.frequency === "monthly") {
        months = [addMonths(month, -1), month, addMonths(month, 1)];
    } else {
        if (!item.payment_month) return null;
        const year = Number(month.slice(0, 4));
        const mm = String(item.payment_month).padStart(2, "0");
        months = [year - 1, year, year + 1].map((y) => `${y}-${mm}`);
    }
    const active = months.filter((m) => isRecurringItemActiveInMonth(item, m));
    return (active.length > 0 ? active : months)
        .map((m) => dueDateInMonth(item, m))
        .reduce((best, due) =>
            Math.abs(daysBetweenISO(date, due)) <
            Math.abs(daysBetweenISO(date, best))
                ? due
                : best,
        );
}

export interface PayableItem {
    item: RecurringItem;
    dueOn: string | null;
}

/** No due date (a yearly item without a payment month) sorts last. */
const daysApart = (date: string, dueOn: string | null) =>
    dueOn ? Math.abs(daysBetweenISO(date, dueOn)) : 9999;

/**
 * Items a spend on `date` can pay, closest due date first: active then, and not
 * paid from CPF OA. `keepId` stays listed even if it ended since.
 */
export function payableItems(
    items: readonly RecurringItem[],
    date: string,
    keepId?: string | null,
): PayableItem[] {
    const month = formatMonth(date);
    return items
        .filter(
            (item) =>
                item.id === keepId ||
                (!item.paid_from_cpf_oa &&
                    getRecurringItemStatus(item, month) === "active"),
        )
        .map((item) => ({ item, dueOn: nearestDueDate(item, date) }))
        .sort(
            (a, b) =>
                daysApart(date, a.dueOn) - daysApart(date, b.dueOn) ||
                a.item.name.localeCompare(b.item.name),
        );
}

/**
 * The end date that stops an item now. A monthly item still due this month
 * ends last month, so its planned amount doesn't count one more time.
 */
export function endItemOn(
    item: RecurringItem,
    today: string = getTodayDateString(),
): string {
    const month = formatMonth(today);
    const isStillDue =
        item.frequency === "monthly" &&
        dueDateInMonth(item, month) > today &&
        !isRecurringItemPaidInMonth(item, month);
    if (!isStillDue) return today;
    const lastMonth = addMonths(month, -1);
    const [year, m] = lastMonth.split("-").map(Number);
    const end = `${lastMonth}-${String(clampDueDay(31, year, m)).padStart(2, "0")}`;
    return item.start_date && item.start_date.slice(0, 10) > end ? today : end;
}
