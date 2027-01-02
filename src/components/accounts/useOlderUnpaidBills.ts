import { useMemo } from "react";
import {
    getUnpaidCardCycles,
    getLatestClosedMonth,
} from "../../lib/creditCardCycles";
import { isCardClosed } from "../../lib/closing";
import { formatCountdown } from "../../lib/dateUtils";
import type { CreditCard, CreditCardStatement } from "../../types/finance";
import type { OlderUnpaidBill } from "./OlderUnpaidStatements";

/**
 * The statement month a card's tile shows in the Current view: the latest one
 * for an open card, the last unpaid bill for a closed card, or null when a
 * closed card owes nothing and so has no tile.
 */
export function getTileMonth(
    card: CreditCard,
    statements: readonly CreditCardStatement[],
    today: string,
): string | null {
    if (!isCardClosed(card)) return getLatestClosedMonth(card, today);
    const unpaid = statements
        .filter((s) => s.card_id === card.id && !s.is_paid)
        .map((s) => s.month)
        .sort();
    return unpaid[unpaid.length - 1] ?? null;
}

/** Logged unpaid bills that no card tile shows, earliest due first. */
export function useOlderUnpaidBills(
    cards: CreditCard[],
    statements: CreditCardStatement[],
    today: string,
): OlderUnpaidBill[] {
    return useMemo(
        () =>
            getUnpaidCardCycles(cards, statements, today).flatMap((cycle) =>
                cycle.statement &&
                cycle.month !== getTileMonth(cycle.card, statements, today)
                    ? [
                          {
                              card: cycle.card,
                              statement: cycle.statement,
                              dueLabel: formatCountdown(cycle.daysUntilDue),
                              isOverdue: cycle.daysUntilDue < 0,
                          },
                      ]
                    : [],
            ),
        [cards, statements, today],
    );
}
