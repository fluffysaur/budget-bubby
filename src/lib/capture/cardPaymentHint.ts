/**
 * Tells when a captured "spend" may really be a credit card bill payment, so
 * Sort Spend can ask. A bank transfer to "CITIBANK NA" could pay a card or a
 * loan: only the person knows, so this never decides by itself. Pure.
 */

import type {
    CreditCard,
    CreditCardStatement,
    InboxItem,
    InboxItemKind,
    MerchantRule,
} from "../../types/finance";
import { detectBank } from "./bankParsers";
import { bankKey, payableCards, planStatementPayment } from "./cardPaymentMatch";

/** Why it looks like a card payment, strongest first. */
export type CardPaymentHint =
    /** Exactly what this card's statement still owes. */
    | { kind: "amount"; card: CreditCard }
    /** Paid to the bank of these cards. */
    | { kind: "bank"; cards: CreditCard[] }
    /** Paid to a card's bank, but no such card has been added. */
    | { kind: "card" }
    /** Used for many bills, cards included. */
    | { kind: "biller"; payee: string };

/** Pays any bill, so one answer says nothing about the next. */
const MANY_BILLS = /\baxs\b/i;
/** Pays bills by card for a fee. Usually for the same thing each time. */
const CARD_BILLER = /\bcard\s?up\b/i;
/** "OCBC alert": the alert named no payee, only the sending bank. */
const UNNAMED = /\balert$/i;
const CARD_WORD = /\b(?:cards?|creditcards?|amex|american express)\b/i;
/**
 * What a bank's own payee name is made of. Any other word means a different
 * payee: "Citibank Singapore Ltd Cards Centre" is the bank, "UOB Plaza Cafe"
 * is not.
 */
const BANK_NAME_WORDS = new Set(
    (
        "dbs posb ocbc uob citi citibank citibanksg hsbc scb stanchart standard " +
        "chartered american express amex maybank trust gxs maribank " +
        "bank banking na n a ltd limited pte corp corporation singapore sg s " +
        "card cards credit creditcard creditcards cc visa mastercard centre center " +
        "bill bills payment payments pymt acct acc account no ending uen giro ref " +
        "my your the to"
    ).split(" "),
);

function isOnlyBankWords(name: string): boolean {
    const words = name
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w && !/\d/.test(w));
    return words.length > 0 && words.every((w) => BANK_NAME_WORDS.has(w));
}

/** The switch-kind migration adds `captured_kind`; without it, don't ask. */
export function canSwitchKind(item: Pick<InboxItem, "captured_kind">): boolean {
    return item.captured_kind !== undefined;
}

/** Whether an answer about this payee can be used for its next payment. */
export function canRememberKind(item: Pick<InboxItem, "merchant">): boolean {
    return !MANY_BILLS.test(item.merchant) && !UNNAMED.test(item.merchant);
}

/** The answer given for this payee before, or null. */
export function rememberedKind(
    item: Pick<InboxItem, "merchant" | "merchant_key">,
    rules: readonly MerchantRule[],
): InboxItemKind | null {
    if (!canRememberKind(item)) return null;
    const rule = rules.find((r) => r.merchant_key === item.merchant_key);
    if (rule?.action === "card_payment") return "card_payment";
    return rule?.is_spend ? "expense" : null;
}

export interface CardPaymentHintInput {
    item: Pick<InboxItem, "merchant" | "amount" | "currency" | "source">;
    cards: CreditCard[];
    statements: CreditCardStatement[];
    /** A shop with a known category: the same amount is then a coincidence. */
    isKnownShop: boolean;
    today: string;
}

export function findCardPaymentHint({
    item,
    cards,
    statements,
    isKnownShop,
    today,
}: CardPaymentHintInput): CardPaymentHint | null {
    const amount = Number(item.amount);
    // Statements are in SGD, and a phone tap or online card purchase is a spend
    if (item.currency !== "SGD" || !(amount > 0)) return null;
    if (item.source?.split("_").includes("wallet")) return null;

    const name = item.merchant.trim();
    const payable = payableCards(cards, statements, today);
    const isUnnamed = UNNAMED.test(name);
    const isBank = !isUnnamed && isOnlyBankWords(name);
    const payeeBank = isBank ? bankKey(detectBank(name)) : null;
    const ofBank = payeeBank
        ? payable.filter((c) => bankKey(c.bank) === payeeBank)
        : [];

    if (isBank || !isKnownShop) {
        const owed = findCardOwing(
            ofBank.length > 0 ? ofBank : payable,
            statements,
            amount,
            today,
        );
        if (owed) return { kind: "amount", card: owed };
    }
    if (ofBank.length > 0) return { kind: "bank", cards: ofBank };
    if (MANY_BILLS.test(name)) return { kind: "biller", payee: "AXS" };
    if (CARD_BILLER.test(name)) return { kind: "biller", payee: "CardUp" };
    if (isBank && CARD_WORD.test(name)) return { kind: "card" };
    return null;
}

/** The one card whose next statement to pay owes exactly `amount`, if any. */
export function findCardOwing(
    cards: CreditCard[],
    statements: CreditCardStatement[],
    amount: number,
    today: string,
): CreditCard | null {
    const owing = cards.filter((card) => {
        const plan = planStatementPayment(card, statements, amount, today);
        return plan.kind === "existing" && plan.outcome === "paid";
    });
    return owing.length === 1 ? owing[0] : null;
}

/** One short line under "Paying a card?". */
export function cardPaymentReason(hint: CardPaymentHint): string {
    switch (hint.kind) {
        case "amount":
            return `Same amount as your ${hint.card.name} statement.`;
        case "bank":
            return hint.cards.length > 1
                ? `You have ${hint.cards.length} cards from this bank.`
                : `Your ${hint.cards[0].name} is from this bank.`;
        case "card":
            return "The payee looks like a card.";
        case "biller":
            return `${hint.payee} can pay card bills.`;
    }
}
