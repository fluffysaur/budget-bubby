/**
 * Closed accounts and credit cards (#512). Closing hides an item from everyday
 * lists and pickers but keeps its history, so past net worth, trends and the
 * roadmap must still be given closed accounts: filter at the list or picker,
 * never at the query.
 */

import type { Account, CreditCard } from "../types/finance";

type Closable = Pick<Account, "closed_at">;

export function isAccountClosed(account: Closable): boolean {
    return Boolean(account.closed_at);
}

export function openAccounts<T extends Closable>(accounts: readonly T[]): T[] {
    return accounts.filter((a) => !isAccountClosed(a));
}

/** Most recently closed first. */
export function closedAccounts<T extends Closable>(
    accounts: readonly T[],
): T[] {
    return accounts.filter(isAccountClosed).sort(newestClosedFirst);
}

export function isCardClosed(
    card: Pick<CreditCard, "is_active" | "closed_at">,
): boolean {
    return !card.is_active || Boolean(card.closed_at);
}

export function openCards<T extends CreditCard>(cards: readonly T[]): T[] {
    return cards.filter((c) => !isCardClosed(c));
}

/** Most recently closed first. */
export function closedCards<T extends CreditCard>(cards: readonly T[]): T[] {
    return cards.filter(isCardClosed).sort(newestClosedFirst);
}

function newestClosedFirst(a: Closable, b: Closable): number {
    return (b.closed_at ?? "").localeCompare(a.closed_at ?? "");
}

/** Accounts that can take the money left in `account` when it closes. */
export function moveTargets(accounts: Account[], account: Account): Account[] {
    return openAccounts(accounts).filter(
        (a) =>
            a.id !== account.id &&
            a.household_id === account.household_id &&
            a.currency === account.currency,
    );
}

/** Messages for the errors `close_account()` raises, shared by both services. */
export const CLOSE_ACCOUNT_ERRORS = {
    account_closed: "This account is closed.",
    account_not_found: "This account no longer exists.",
    move_target_invalid: "Choose another open account.",
    move_target_currency: "Choose an account in the same currency.",
    future_balance: "Remove the balance dated in the future first.",
    close_date_invalid: "Check this device's date, then try again.",
} as const;
