/**
 * Which due dates are paid (#508). A payment covers one due date: that month
 * for a monthly item, that year for a yearly one, so a yearly item paid for
 * August 2026 has nothing due until August 2027. Pure.
 */

import type { RecurringItem, RecurringPayment } from "../types/finance";
import { formatISODate, formatMonth, getNextDueDate } from "./dateUtils";
import {
    isRecurringItemActiveInMonth,
    resolveRecurringStartDate,
    type GoalDates,
} from "./recurringItems";
import { dueDateInMonth } from "./recurringLinks";

/** The payments that cover the due date `dueOn`. Two can, and both count. */
export function paymentsFor(
    item: RecurringItem,
    dueOn: string | null,
): RecurringPayment[] {
    if (!dueOn) return [];
    const period = item.frequency === "monthly" ? 7 : 4;
    return (item.payments ?? []).filter(
        (p) => (p.due_on ?? p.date).slice(0, period) === dueOn.slice(0, period),
    );
}

export function isDueDatePaid(
    item: RecurringItem,
    dueOn: string | null,
): boolean {
    return paymentsFor(item, dueOn).length > 0;
}

/**
 * Whether a charge for `dueOn` shows today's price: a second charge for one
 * due date is extra, and one sorted after a later payment is the old price.
 */
export function showsLatestPrice(
    item: RecurringItem,
    dueOn: string | null,
): boolean {
    return (
        !isDueDatePaid(item, dueOn) &&
        !(item.payments ?? []).some(
            (p) => dueOn && (p.due_on ?? p.date) > dueOn,
        )
    );
}

/** The first due date on or after `from` that isn't paid yet. */
export function nextUnpaidDueDate(
    item: RecurringItem,
    from: Date,
): Date | null {
    let due = getNextDueDate(item, from);
    while (due && isDueDatePaid(item, formatISODate(due))) {
        due = getNextDueDate(
            item,
            new Date(due.getFullYear(), due.getMonth(), due.getDate() + 1),
        );
    }
    return due;
}

/** Payments newest first. */
export function pastPayments(item: RecurringItem): RecurringPayment[] {
    return [...(item.payments ?? [])].sort((a, b) =>
        b.date.localeCompare(a.date),
    );
}

export interface DueItem {
    item: RecurringItem;
    dueOn: string;
    /** What was really paid, or null when it isn't paid yet. */
    paid: number | null;
}

/**
 * Items due in `month`, in date order: monthly ones, and yearly ones in their
 * payment month. Items paid from CPF OA are left out, as no spend pays them.
 */
export function dueInMonth(
    items: readonly RecurringItem[],
    month: string,
    goalsById?: GoalDates,
): DueItem[] {
    return items
        .flatMap((item): DueItem[] => {
            if (item.paid_from_cpf_oa) return [];
            if (
                item.frequency === "annually" &&
                item.payment_month !== Number(month.slice(5, 7))
            )
                return [];
            if (!isRecurringItemActiveInMonth(item, month, goalsById))
                return [];
            const dueOn = dueDateInMonth(item, month);
            const payments = paymentsFor(item, dueOn);
            if (payments.length > 0) {
                const paid = payments.reduce((sum, p) => sum + p.amount, 0);
                return [{ item, dueOn, paid: Math.round(paid * 100) / 100 }];
            }
            // Starts after, or ended before, this month's due date
            const start = resolveRecurringStartDate(item, goalsById);
            if (start && start.slice(0, 10) > dueOn) return [];
            if (item.end_date && item.end_date.slice(0, 10) < dueOn) return [];
            return [{ item, dueOn, paid: null }];
        })
        .sort(
            (a, b) =>
                a.dueOn.localeCompare(b.dueOn) ||
                a.item.name.localeCompare(b.item.name),
        );
}

export interface UpcomingBill {
    item: RecurringItem;
    /** Null for a yearly item without a payment month. */
    dueOn: Date | null;
}

/** Nothing due this soon counts as "All Paid". */
const SOON_DAYS = 7;

/**
 * Home's bills by their next unpaid due date, soonest first. `allPaid` once
 * everything due this month is paid and nothing else is due within a week.
 */
export function upcomingBills(
    items: readonly RecurringItem[],
    today: Date,
): { bills: UpcomingBill[]; allPaid: boolean } {
    const todayStr = formatISODate(today);
    const bills = items
        .filter((item) => !item.end_date || item.end_date >= todayStr)
        .map((item) => ({ item, dueOn: nextUnpaidDueDate(item, today) }))
        .filter(
            ({ item, dueOn }) =>
                // Paid to the end: there is no next one
                !dueOn ||
                !item.payments?.length ||
                isRecurringItemActiveInMonth(item, formatMonth(dueOn)),
        )
        .sort(
            (a, b) =>
                (a.dueOn?.getTime() ?? Infinity) -
                (b.dueOn?.getTime() ?? Infinity),
        );
    const thisMonth = dueInMonth(items, formatMonth(today));
    const soon = formatISODate(
        new Date(
            today.getFullYear(),
            today.getMonth(),
            today.getDate() + SOON_DAYS,
        ),
    );
    const first = bills[0]?.dueOn;
    return {
        bills,
        allPaid:
            thisMonth.length > 0 &&
            thisMonth.every((due) => due.paid !== null) &&
            (!first || formatISODate(first) > soon),
    };
}
