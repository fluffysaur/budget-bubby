/**
 * What happens after an inbox item is confirmed, wherever it was confirmed
 * (triage card, batch, Edit form, From Inbox chip): remember the merchant's
 * category, tell listeners, and refresh the inbox.
 */

import { financeService } from "../../services/financeService";
import { queryClient } from "../queryClient";
import { keys } from "../queryKeys";
import { storeLastSplit } from "../lastSplit";
import { dispatchInboxExpenseAdded } from "../capture/inboxExpense";
import { emitInboxEvent, type InboxEventMap } from "./inboxEvents";
import type {
    CreateExpenseInput,
    InboxItem,
    InboxItemsResult,
    MerchantRule,
} from "../../types/finance";

/** Pending items left in the cached inbox list. */
export function cachedPendingCount(): number {
    const cached = queryClient.getQueryData<InboxItemsResult>(keys.inbox.items);
    return cached?.items.length ?? 0;
}

export async function afterInboxConfirmed(params: {
    item: Pick<InboxItem, "id" | "merchant_key" | "suggested_category_id">;
    expenseId: string;
    input: CreateExpenseInput;
    via: InboxEventMap["inbox:item-confirmed"]["via"];
    guessedCategoryId: string | null;
    /** Answered "A spend" to "Paying a card?": remember not to ask. */
    isSpend?: boolean;
    /** The suggested recurring item was taken off: stop suggesting it. */
    forgetsItem?: boolean;
    /** Pending items left; defaults to the cached list minus this item. */
    remaining?: number;
}): Promise<void> {
    const { item, expenseId, input, via, guessedCategoryId } = params;
    storeLastSplit(input.is_shared);
    dispatchInboxExpenseAdded(expenseId, input);

    const remaining =
        params.remaining ??
        (
            queryClient.getQueryData<InboxItemsResult>(keys.inbox.items)
                ?.items ?? []
        ).filter((i) => i.id !== item.id).length;

    emitInboxEvent("inbox:item-confirmed", {
        itemId: item.id,
        expenseId,
        amountSgd: input.amount,
        categoryId: input.category_id ?? null,
        usedSuggestion:
            Boolean(guessedCategoryId) &&
            guessedCategoryId === (input.category_id ?? null),
        via,
        remaining,
    });

    // Remember merchant -> category (and Mine/Shared, and the recurring item it
    // pays). Best effort. A rule needs a category, so without one the item is
    // added to the shop's existing rule, if it has one.
    const linkedItemId = input.recurring_item_id ?? null;
    const categoryId =
        input.category_id ??
        (linkedItemId
            ? queryClient
                  .getQueryData<MerchantRule[]>(keys.inbox.rules)
                  ?.find(
                      (r) =>
                          r.merchant_key === item.merchant_key &&
                          r.action === "categorise",
                  )?.category_id
            : null);
    if (categoryId) {
        try {
            await financeService.upsertMerchantRule({
                merchant_key: item.merchant_key,
                action: "categorise",
                category_id: categoryId,
                is_shared: input.is_shared,
                ...(params.isSpend ? { is_spend: true } : {}),
                ...(linkedItemId || params.forgetsItem
                    ? { recurring_item_id: linkedItemId }
                    : {}),
                hit_increment: 1,
            });
        } catch (err) {
            console.debug("Merchant rule not saved:", err);
        }
    }
}
