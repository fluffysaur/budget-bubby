import { formatMonth } from "../../lib/dateUtils";
import {
    isRecurringItemActiveInMonth,
    resolveRecurringStartDate,
} from "../../lib/recurringItems";
import { nextUnpaidDueDate } from "../../lib/recurringPaid";
import type { RecurringItem, SavingsGoal } from "../../types/finance";

/** The next unpaid due date on or after `today` and the item's start. */
export function getNextRecurringDate(
    item: RecurringItem,
    today: Date,
    goalsById?: ReadonlyMap<string, Pick<SavingsGoal, "target_date">>,
): Date | null {
    const start = resolveRecurringStartDate(item, goalsById);
    let from = today;
    if (start) {
        const [y, m, d] = start.split("-").map(Number);
        const startDate = new Date(y, m - 1, d || 1);
        if (startDate > today) from = startDate;
    }
    const date = nextUnpaidDueDate(item, from);
    if (!date) return null;
    return isRecurringItemActiveInMonth(item, formatMonth(date), goalsById)
        ? date
        : null;
}
