/**
 * Suggests the recurring item a captured spend pays for (#508). The shop has to
 * be remembered or share the item's name; amount and due date then choose
 * between those items. Pure.
 */

import type {
    CreateExpenseInput,
    InboxItem,
    MerchantRule,
    RecurringItem,
} from "../types/finance";
import { normalizeMerchant } from "./capture/merchant";
import { daysBetweenISO } from "./dateUtils";
import { isRecurringItemOwnedBy } from "./recurringItems";
import { payableItems, type PayableItem } from "./recurringLinks";
import { isDueDatePaid } from "./recurringPaid";

/** Words that say what an item is, not who charges for it. */
const GENERIC = new Set(
    (
        "plan plans premium basic standard family individual duo student " +
        "subscription membership member monthly annual annually yearly year " +
        "bill bills fee fees payment insurance policy tax home house " +
        "car phone mobile internet broadband water gas electricity the my and " +
        "pte ltd inc llc com net www sg singapore"
    ).split(" "),
);

const keyWords = (name: string): string[] =>
    normalizeMerchant(name)
        .split(" ")
        .filter((word) => word.length > 1 && !GENERIC.has(word));

/** "Income Tax" is not from the insurer called Income. */
const itemWords = ({ name, type }: Pick<RecurringItem, "name" | "type">) =>
    keyWords(name).filter((word) => type !== "tax" || word !== "income");

/** Same first real word ("netflix com", "Netflix Premium"), or one holds all of the other. */
export function isSameShop(
    merchantKey: string,
    recurring: Pick<RecurringItem, "name" | "type">,
): boolean {
    const shop = keyWords(merchantKey);
    const item = itemWords(recurring);
    if (shop.length === 0 || item.length === 0) return false;
    if (shop[0] === item[0]) return true;
    return (
        item.every((word) => shop.includes(word)) ||
        shop.every((word) => item.includes(word))
    );
}

/**
 * Too far off to be this item, such as S$85 of shopping where a S$4.99
 * subscription also bills. Bills vary, and S$0 means no amount was set.
 */
function isLikelyAmount(item: RecurringItem, amount: number): boolean {
    if (item.type === "bill" || !(item.amount > 0)) return true;
    return amount >= item.amount / 2 && amount <= item.amount * 2;
}

/** Close enough that the amount alone says which item it is. */
const isCloseAmount = (item: RecurringItem, amount: number) =>
    Math.abs(amount - item.amount) <= Math.max(0.05, item.amount * 0.05);

/**
 * The item this shop paid for last time: saved with the shop, or else the one
 * its last sorted capture is linked to (a shop is only saved with a category,
 * and insurance often has none).
 */
export function rememberedItemId(
    merchantKey: string,
    rules: readonly MerchantRule[],
    confirmed: readonly InboxItem[],
    items: readonly RecurringItem[],
): string | null {
    const rule = rules.find((r) => r.merchant_key === merchantKey);
    if (rule?.recurring_item_id) return rule.recurring_item_id;
    const last = confirmed
        .filter((c) => c.merchant_key === merchantKey && c.expense_id)
        .sort((a, b) => b.captured_at.localeCompare(a.captured_at))[0];
    if (!last) return null;
    return (
        items.find((item) =>
            item.payments?.some((p) => p.expense_id === last.expense_id),
        )?.id ?? null
    );
}

export interface RecurringSuggestion {
    /** The likely item. */
    match: PayableItem | null;
    /** Several could be it, and only the person knows which. */
    options: PayableItem[];
}

const NO_SUGGESTION: RecurringSuggestion = { match: null, options: [] };
const MAX_OPTIONS = 3;

/** The only entry with the lowest score, if one stands out. */
function best(
    options: PayableItem[],
    score: (option: PayableItem) => number,
): PayableItem | null {
    const scores = options.map(score);
    const lowest = Math.min(...scores);
    const winners = options.filter((_, i) => scores[i] === lowest);
    return winners.length === 1 ? winners[0] : null;
}

export function suggestRecurringItem({
    merchantKey,
    amount,
    date,
    memberId,
    rememberedId,
    items,
}: {
    merchantKey: string;
    /** In SGD. */
    amount: number;
    date: string;
    memberId: string;
    rememberedId: string | null;
    items: readonly RecurringItem[];
}): RecurringSuggestion {
    if (items.length === 0) return NO_SUGGESTION;
    const options = payableItems(items, date).filter(
        ({ item, dueOn }) =>
            (item.id === rememberedId || isSameShop(merchantKey, item)) &&
            isRecurringItemOwnedBy(item, memberId) &&
            !isDueDatePaid(item, dueOn) &&
            isLikelyAmount(item, amount),
    );
    if (options.length === 0) return NO_SUGGESTION;
    if (options.length === 1) return { match: options[0], options: [] };

    const close = options.filter(({ item }) => isCloseAmount(item, amount));
    const match =
        close.length === 1
            ? close[0]
            : close.length > 1
              ? (best(close, ({ dueOn }) =>
                    dueOn
                        ? Math.abs(daysBetweenISO(date, dueOn))
                        : Number.MAX_SAFE_INTEGER,
                ) ??
                close.find(({ item }) => item.id === rememberedId) ??
                null)
              : null;
    return match
        ? { match, options: [] }
        : { match: null, options: options.slice(0, MAX_OPTIONS) };
}

/** Exchange rates move a foreign price by a little every month. */
const FX_TOLERANCE = 0.05;

/**
 * The new price when a charge shows its item costs something else now, or
 * null. Bills vary, and a split charge is only part of the price.
 */
export function changedPrice(
    item: RecurringItem,
    input: Pick<CreateExpenseInput, "amount" | "original_currency">,
    isSplit: boolean,
): number | null {
    if (item.type === "bill" || isSplit || !(input.amount > 0)) return null;
    const change = Math.abs(input.amount - item.amount);
    const isForeign = (input.original_currency ?? "SGD") !== "SGD";
    const ignored = isForeign ? item.amount * FX_TOLERANCE : 0;
    return change > ignored + 0.004 ? input.amount : null;
}
