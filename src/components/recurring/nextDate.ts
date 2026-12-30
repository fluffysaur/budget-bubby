import { formatMonth, getNextDueDate } from "../../lib/dateUtils";
import {
    isRecurringItemActiveInMonth,
    resolveRecurringStartDate,
} from "../../lib/recurringItems";
import type { RecurringItem, SavingsGoal } from "../../types/finance";

/** The next date an item falls due on or after `today` and its start. */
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
    const date = getNextDueDate(item, from);
    if (!date) return null;
    return isRecurringItemActiveInMonth(item, formatMonth(date), goalsById)
        ? date
        : null;
}
