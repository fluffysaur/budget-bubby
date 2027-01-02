/**
 * Matches a captured card bill payment (#426) to one of the household's
 * credit cards and to the statement it pays. Pure: used by the Inbox to show
 * the match and by the demo store to confirm it.
 */

import type {
    CreditCard,
    CreditCardStatement,
    InboxItem,
} from "../../types/finance";
import {
    addMonths,
    getDefaultStatementDueDate,
    getTodayDateString,
} from "../dateUtils";
import { isCardClosed } from "../closing";
import { getLatestClosedMonth } from "../creditCardCycles";
import { isPartialPayment } from "../creditCardPayments";
import { detectBank, extractCardLast4 } from "./bankParsers";

export type CardMatch =
    | { status: "matched"; card: CreditCard }
    /** Two or more cards fit, or none did: the person picks one of `options`. */
    | { status: "ambiguous" | "none"; options: CreditCard[] };

/** POSB cards are DBS cards. */
export function bankKey(text: string | null | undefined): string | null {
    if (!text) return null;
    const bank = detectBank(text) ?? text.trim().toLowerCase();
    return bank === "POSB" ? "DBS" : bank || null;
}

/** Cards a payment can go to: open ones, and closed ones that still owe. */
export function payableCards(
    cards: CreditCard[],
    statements: CreditCardStatement[],
    today: string,
): CreditCard[] {
    return cards.filter(
        (card) =>
            !isCardClosed(card) ||
            planStatementPayment(card, statements, 0, today).kind ===
                "existing",
    );
}

export function matchPaymentCard(
    item: Pick<InboxItem, "card_name" | "merchant">,
    cards: CreditCard[],
    statements: CreditCardStatement[] = [],
    today: string = getTodayDateString(),
): CardMatch {
    const payable = payableCards(cards, statements, today);
    const pick = (fits: CreditCard[]): CardMatch | null =>
        fits.length === 1
            ? { status: "matched", card: fits[0] }
            : fits.length > 1
              ? { status: "ambiguous", options: fits }
              : null;

    const last4 = extractCardLast4(item.card_name);
    if (last4) {
        const byDigits = pick(payable.filter((c) => c.last4 === last4));
        if (byDigits) return byDigits;
    }

    const bank = bankKey(detectBank(`${item.card_name ?? ""} ${item.merchant}`));
    if (bank) {
        const byBank = pick(payable.filter((c) => bankKey(c.bank) === bank));
        if (byBank) return byBank;
    }

    return { status: "none", options: payable };
}

export type PaymentOutcome = "partial" | "paid" | "over";

export type StatementPlan =
    | {
          kind: "existing";
          statement: CreditCardStatement;
          outcome: PaymentOutcome;
          /** Part-paid before this payment. */
          alreadyPaid: number;
          /** Still owed after this payment (0 when paid or over). */
          left: number;
          /** Paid above what was owed; not carried to the next one. */
          extra: number;
      }
    | {
          /** Nothing to pay: offer to create one for the payment. */
          kind: "new";
          month: string;
          dueDate: string;
      };

const cents = (n: number) => Math.round(n * 100) / 100;

/** What is still owed on a statement; a part-paid one has is_paid set. */
function stillOwed(
    s: Pick<CreditCardStatement, "statement_amount" | "amount_paid">,
): number {
    return cents(Number(s.statement_amount) - Number(s.amount_paid ?? 0));
}

/**
 * The card's oldest unpaid statement, else its part-paid one while that cycle
 * is still the current one (later, the balance rolls into the next bill), else
 * a draft for a new statement.
 */
export function planStatementPayment(
    card: CreditCard,
    statements: CreditCardStatement[],
    amount: number,
    today: string,
): StatementPlan {
    const own = statements.filter((s) => s.card_id === card.id);
    const oldestUnpaid = own
        .filter((s) => !s.is_paid)
        .sort((a, b) => a.month.localeCompare(b.month))[0];

    const closedMonth = getLatestClosedMonth(card, today);
    const latest = [...own].sort((a, b) => b.month.localeCompare(a.month))[0];
    const topUp =
        latest && latest.month >= closedMonth && isPartialPayment(latest)
            ? latest
            : undefined;

    const target = oldestUnpaid ?? topUp;
    if (target) {
        const alreadyPaid = Number(target.amount_paid ?? 0);
        const owed = stillOwed(target);
        const outcome: PaymentOutcome =
            amount < owed ? "partial" : amount === owed ? "paid" : "over";
        return {
            kind: "existing",
            statement: target,
            outcome,
            alreadyPaid,
            left: cents(Math.max(owed - amount, 0)),
            extra: cents(Math.max(amount - owed, 0)),
        };
    }

    // The current cycle, or the next one when it is already logged.
    let month = closedMonth;
    while (own.some((s) => s.month === month)) month = addMonths(month, 1);
    return {
        kind: "new",
        month,
        dueDate: getDefaultStatementDueDate(
            month,
            card.due_day || 5,
            card.billing_day,
        ),
    };
}

/** The statement fields a confirm writes, shared by the demo store. */
export function paidStatementFields(
    statement: Pick<CreditCardStatement, "statement_amount" | "amount_paid">,
    amount: number,
): Pick<CreditCardStatement, "is_paid" | "amount_paid"> {
    return {
        is_paid: true,
        amount_paid:
            amount < stillOwed(statement)
                ? cents(Number(statement.amount_paid ?? 0) + amount)
                : null,
    };
}
