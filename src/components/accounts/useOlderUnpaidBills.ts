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
 * Logged unpaid bills that no card tile shows, earliest due first: all but each
 * open card's latest, and every one of a closed card's.
 */
export function useOlderUnpaidBills(
    cards: CreditCard[],
    statements: CreditCardStatement[],
    today: string,
): OlderUnpaidBill[] {
    return useMemo(
        () =>
            getUnpaidCardCycles(cards, statements, today).flatMap((cycle) =>
                cycle.statement &&
                (isCardClosed(cycle.card) ||
                    cycle.month !== getLatestClosedMonth(cycle.card, today))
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
