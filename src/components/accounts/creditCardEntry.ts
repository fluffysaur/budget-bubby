/**
 * One card's cycle as the Credit Cards page shows it, and its due wording.
 */

import {
    formatCountdown,
    formatDisplayDate,
    getTodayDateString,
} from "../../lib/dateUtils";
import type { CardCycle } from "../../lib/creditCardCycles";
import type { CreditCard, CreditCardStatement } from "../../types/finance";

export interface DueStatus {
    label: string;
    isOverdue: boolean;
    isDueToday: boolean;
    daysDiff: number;
}

export interface CreditCardEntry {
    card: CreditCard;
    cardMonth: string;
    stmt: CreditCardStatement | undefined;
    /** Dates from the card's settings; set only when nothing is logged. */
    pendingCycle: CardCycle | null;
    status: DueStatus;
}

export function getRelativeDueLabel(
    dueDateStr: string,
    isPaid: boolean,
    paidAt?: string | null,
): DueStatus {
    if (isPaid) {
        const formatted = paidAt ? formatDisplayDate(paidAt.slice(0, 10)) : "";
        return {
            label: formatted ? `Paid on ${formatted}` : "Paid",
            isOverdue: false,
            isDueToday: false,
            daysDiff: 0,
        };
    }

    const todayParts = getTodayDateString().split("-").map(Number);
    const dueParts = dueDateStr.split("-").map(Number);
    const today = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]);
    const due = new Date(dueParts[0], dueParts[1] - 1, dueParts[2]);

    const diffDays = Math.round(
        (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
    );

    return {
        label: formatCountdown(diffDays),
        isOverdue: diffDays < 0,
        isDueToday: diffDays === 0,
        daysDiff: diffDays,
    };
}
