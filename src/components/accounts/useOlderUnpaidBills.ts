import { useMemo } from "react";
import {
    getUnpaidCardCycles,
    getLatestClosedMonth,
} from "../../lib/creditCardCycles";
import { formatCountdown } from "../../lib/dateUtils";
import type { CreditCard, CreditCardStatement } from "../../types/finance";
import type { OlderUnpaidBill } from "./OlderUnpaidStatements";

/** Logged unpaid bills other than each card's latest, earliest due first. */
export function useOlderUnpaidBills(
    cards: CreditCard[],
    statements: CreditCardStatement[],
    today: string,
): OlderUnpaidBill[] {
    return useMemo(
        () =>
            getUnpaidCardCycles(cards, statements, today).flatMap((cycle) =>
                cycle.statement &&
                cycle.month !== getLatestClosedMonth(cycle.card, today)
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
