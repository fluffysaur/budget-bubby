/**
 * Capture Inbox queries. The inbox refetches on focus and when an iOS PWA
 * resumes (visibilitychange), unlike the app-wide 5 minute default.
 */

import { useEffect } from "react";
import { useMutation, useQuery, type QueryClient } from "@tanstack/react-query";
import { financeService } from "../../services/financeService";
import { isOnline } from "../../services/offlineSyncQueue";
import { afterInboxConfirmed } from "../../lib/inbox/inboxConfirm";
import { invalidateDomain, keys } from "../../lib/queryKeys";
import { uncachePayment } from "../../lib/recurringPaymentCache";
import { optimisticallyInsertExpense } from "./expenses";
import { useSafeQueryClient } from "./shared";
import type { InboxEventMap } from "../../lib/inbox/inboxEvents";
import type {
    CaptureTokensResult,
    ConfirmCardPaymentInput,
    CreateExpenseInput,
    Expense,
    InboxItem,
    InboxItemKind,
    InboxItemsResult,
    InboxSummary,
    MerchantRule,
} from "../../types/finance";

const INBOX_STALE_MS = 30_000;

/** Refetch inbox queries when the app becomes visible again. */
function useRefetchInboxOnVisible() {
    const queryClient = useSafeQueryClient();
    useEffect(() => {
        if (typeof document === "undefined") return;
        const onVisible = () => {
            if (document.visibilityState === "visible") {
                queryClient.invalidateQueries({ queryKey: keys.inbox.all });
            }
        };
        document.addEventListener("visibilitychange", onVisible);
        return () =>
            document.removeEventListener("visibilitychange", onVisible);
    }, [queryClient]);
}

/** The signed-in member's own pending items (scoped in the service). */
export function useInboxQuery(options: { enabled?: boolean } = {}) {
    useRefetchInboxOnVisible();
    const queryClient = useSafeQueryClient();
    return useQuery<InboxItemsResult>(
        {
            queryKey: keys.inbox.items,
            queryFn: () => financeService.getInboxItems("pending"),
            enabled: options.enabled ?? true,
            staleTime: INBOX_STALE_MS,
            refetchOnWindowFocus: true,
            refetchOnMount: true,
        },
        queryClient,
    );
}

/** The signed-in member's pending count and total (scoped in the service). */
export function useInboxSummary(memberId?: string) {
    useRefetchInboxOnVisible();
    return useQuery<InboxSummary>({
        queryKey: keys.inbox.summary(memberId),
        queryFn: () => financeService.getInboxSummary(memberId),
        staleTime: INBOX_STALE_MS,
        refetchOnWindowFocus: true,
        refetchOnMount: true,
    });
}

export function useMerchantRulesQuery() {
    return useQuery<MerchantRule[]>({
        queryKey: keys.inbox.rules,
        queryFn: () => financeService.getMerchantRules(),
    });
}

export function useCaptureTokensQuery(memberId?: string) {
    return useQuery<CaptureTokensResult>({
        queryKey: keys.inbox.tokens(memberId),
        queryFn: () => financeService.listCaptureTokens(memberId),
    });
}

/**
 * Recently confirmed items, for the names used before at a merchant. The
 * inbox keeps confirmed rows for 90 days.
 */
export function useConfirmedInboxQuery(options: { enabled?: boolean } = {}) {
    return useQuery<InboxItemsResult>({
        queryKey: keys.inbox.confirmed,
        queryFn: () => financeService.getInboxItems("confirmed"),
        enabled: options.enabled ?? true,
        staleTime: INBOX_STALE_MS,
    });
}

/** An item taken off the cached list, with where it was. */
interface RemovedInboxItem {
    item: InboxItem;
    index: number;
}

function bumpPendingCount(queryClient: QueryClient, by: number) {
    queryClient.setQueriesData<InboxSummary>(
        { queryKey: keys.inbox.summaryAll },
        (old) =>
            old
                ? { ...old, pendingCount: Math.max(0, old.pendingCount + by) }
                : old,
    );
}

/** Takes one item off the cached inbox. */
async function takeInboxItem(
    queryClient: QueryClient,
    id: string,
): Promise<RemovedInboxItem | null> {
    await queryClient.cancelQueries({ queryKey: keys.inbox.items });
    await queryClient.cancelQueries({ queryKey: keys.inbox.summaryAll });
    const cached = queryClient.getQueryData<InboxItemsResult>(keys.inbox.items);
    const index = cached?.items.findIndex((i) => i.id === id) ?? -1;
    if (!cached || index < 0) return null;
    queryClient.setQueryData<InboxItemsResult>(keys.inbox.items, {
        ...cached,
        items: cached.items.filter((i) => i.id !== id),
    });
    bumpPendingCount(queryClient, -1);
    return { item: cached.items[index], index };
}

/**
 * Puts one item back. Only this item: other cards may have been sorted since,
 * so restoring a snapshot of the whole list would bring those back too.
 */
function putInboxItemBack(
    queryClient: QueryClient,
    removed: RemovedInboxItem | null | undefined,
) {
    if (!removed) return;
    const cached = queryClient.getQueryData<InboxItemsResult>(keys.inbox.items);
    if (!cached || cached.items.some((i) => i.id === removed.item.id)) return;
    const items = [...cached.items];
    items.splice(removed.index, 0, removed.item);
    queryClient.setQueryData<InboxItemsResult>(keys.inbox.items, {
        ...cached,
        items,
    });
    bumpPendingCount(queryClient, 1);
}

/** Puts an undone item back where its capture time belongs. */
function returnInboxItem(queryClient: QueryClient, item: InboxItem) {
    const items =
        queryClient.getQueryData<InboxItemsResult>(keys.inbox.items)?.items ??
        [];
    const at = items.findIndex((i) => i.captured_at < item.captured_at);
    putInboxItemBack(queryClient, {
        item: { ...item, status: "pending" },
        index: at < 0 ? items.length : at,
    });
}

/** Drops one expense from every cached expense list. */
function dropCachedExpense(queryClient: QueryClient, id: string | undefined) {
    if (!id) return;
    const without = (old: Expense[] | undefined) =>
        old?.some((e) => e.id === id) ? old.filter((e) => e.id !== id) : old;
    queryClient.setQueriesData<Expense[]>(
        { queryKey: keys.expenses.all },
        without,
    );
    queryClient.setQueryData<Expense[]>(keys.expenses.every, without);
    uncachePayment(queryClient, id);
}

function refreshInbox(queryClient: QueryClient) {
    void queryClient.invalidateQueries({
        queryKey: keys.inbox.all,
        refetchType: "all",
    });
}

export interface ConfirmInboxItemParams {
    item: Pick<InboxItem, "id" | "merchant_key" | "suggested_category_id">;
    input: CreateExpenseInput;
    via: InboxEventMap["inbox:item-confirmed"]["via"];
    guessedCategoryId: string | null;
    /** Captured as a card payment, but it is a spend. */
    switchKind?: boolean;
    /** Remember that this payee is a spend. */
    isSpend?: boolean;
    /** Stop suggesting the recurring item this shop paid for. */
    forgetsItem?: boolean;
    /** The saved expense's id, before any list is refetched with it. */
    onConfirmed?: (expenseId: string) => void;
}

/** Corrects the item first: the database never lets a card payment be spend. */
async function switchKindTo(
    itemId: string,
    kind: InboxItemKind,
    isNeeded: boolean | undefined,
) {
    if (isNeeded) await financeService.setInboxItemKind(itemId, kind);
}

export interface InboxMutationOptions {
    /** The caller shows failures itself, so the general error toast stays away. */
    quiet?: boolean;
}

/**
 * Optimistic mutation for confirming an inbox item as an expense.
 * Immediately removes item from pending cache, rolls back on error.
 */
export function useConfirmInboxItemMutation(options?: InboxMutationOptions) {
    const queryClient = useSafeQueryClient();

    return useMutation<
        string,
        Error,
        ConfirmInboxItemParams,
        { removed: RemovedInboxItem | null; expenseId: string }
    >(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: async ({
                item,
                input,
                via,
                guessedCategoryId,
                switchKind,
                isSpend,
                forgetsItem,
                onConfirmed,
            }) => {
                await switchKindTo(item.id, "expense", switchKind);
                const expenseId = await financeService.confirmInboxItem(
                    item.id,
                    input,
                );
                onConfirmed?.(expenseId);
                await afterInboxConfirmed({
                    item,
                    expenseId,
                    input,
                    via,
                    guessedCategoryId,
                    isSpend,
                    forgetsItem,
                });
                return expenseId;
            },
            onMutate: async ({ item, input }) => {
                const removed = await takeInboxItem(queryClient, item.id);
                const { optimisticExpense } = await optimisticallyInsertExpense(
                    queryClient,
                    { ...input },
                );
                return { removed, expenseId: optimisticExpense.id };
            },
            onError: (_err, _vars, context) => {
                putInboxItemBack(queryClient, context?.removed);
                dropCachedExpense(queryClient, context?.expenseId);
            },
            onSettled: (_data, _err, vars) => {
                if (isOnline()) {
                    refreshInbox(queryClient);
                    invalidateDomain(queryClient, "expenses");
                    if (vars?.input?.goal_id) {
                        invalidateDomain(queryClient, "goals");
                    }
                }
            },
        },
        queryClient,
    );
}

export interface ConfirmCardPaymentParams {
    itemId: string;
    input: ConfirmCardPaymentInput;
    /** Captured as a spend, but it is a card payment. */
    switchKind?: boolean;
    /** Remember that this payee is a card payment. */
    rememberPayee?: string;
}

/**
 * Confirms a card bill payment (#426): marks the statement paid or part-paid.
 * The item leaves the list at once and comes back if saving fails.
 */
export function useConfirmCardPaymentMutation(options?: InboxMutationOptions) {
    const queryClient = useSafeQueryClient();
    return useMutation<
        string,
        Error,
        ConfirmCardPaymentParams,
        { removed: RemovedInboxItem | null }
    >(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: async ({
                itemId,
                input,
                switchKind,
                rememberPayee,
            }) => {
                await switchKindTo(itemId, "card_payment", switchKind);
                const id = await financeService.confirmCardPayment(
                    itemId,
                    input,
                );
                // Best effort, like the category of a purchase
                if (rememberPayee) {
                    await financeService
                        .upsertMerchantRule({
                            merchant_key: rememberPayee,
                            action: "card_payment",
                            is_spend: false,
                        })
                        .catch((err: unknown) =>
                            console.debug("Merchant rule not saved:", err),
                        );
                }
                return id;
            },
            onMutate: async ({ itemId }) => ({
                removed: await takeInboxItem(queryClient, itemId),
            }),
            onError: (_err, _vars, context) =>
                putInboxItemBack(queryClient, context?.removed),
            onSuccess: () => {
                refreshInbox(queryClient);
                invalidateDomain(queryClient, "cards");
            },
        },
        queryClient,
    );
}

export interface ReplaceLoggedExpenseParams {
    item: InboxItem;
    expenseId: string;
    input: CreateExpenseInput;
    /** Captured as a card payment, but it is a spend. */
    switchKind?: boolean;
}

/**
 * "Keep new" on a likely duplicate: the logged expense takes the capture's
 * name, amount, time and category.
 */
export function useReplaceLoggedExpenseMutation(
    options?: InboxMutationOptions,
) {
    const queryClient = useSafeQueryClient();
    return useMutation<
        string,
        Error,
        ReplaceLoggedExpenseParams,
        { removed: RemovedInboxItem | null }
    >(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: async ({ item, expenseId, input, switchKind }) => {
                await switchKindTo(item.id, "expense", switchKind);
                if (canUndoConfirm(item)) {
                    return financeService.replaceLoggedExpense(
                        item.id,
                        expenseId,
                        input,
                    );
                }
                // Before the undo migration: the same result in two writes
                await financeService.updateExpense(expenseId, {
                    item: input.item,
                    amount: input.amount,
                    date: input.date,
                    time: input.time,
                    original_amount: input.original_amount,
                    original_currency: input.original_currency,
                    exchange_rate: input.exchange_rate,
                    ...(input.category_id
                        ? { category_id: input.category_id }
                        : {}),
                });
                await financeService.resolveInboxItem(item.id, "duplicate");
                return expenseId;
            },
            onMutate: async ({ item }) => ({
                removed: await takeInboxItem(queryClient, item.id),
            }),
            onError: (_err, _vars, context) =>
                putInboxItemBack(queryClient, context?.removed),
            onSettled: () => {
                refreshInbox(queryClient);
                invalidateDomain(queryClient, "expenses");
            },
        },
        queryClient,
    );
}

/** "Keep both": stops flagging these items, or flags them again. */
export function useDismissDuplicateMutation(options?: InboxMutationOptions) {
    const queryClient = useSafeQueryClient();
    return useMutation<void, Error, { itemIds: string[]; dismissed: boolean }>(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: ({ itemIds, dismissed }) =>
                financeService.dismissInboxDuplicate(itemIds, dismissed),
            onSettled: () => refreshInbox(queryClient),
        },
        queryClient,
    );
}

/** The undo migration adds `duplicate_dismissed`; without it confirms are final. */
export function canUndoConfirm(item: InboxItem): boolean {
    return item.duplicate_dismissed !== undefined;
}

/** Reverses a confirmed purchase, card bill or replaced expense. */
export function useUndoInboxConfirmMutation(options?: InboxMutationOptions) {
    const queryClient = useSafeQueryClient();
    return useMutation<void, Error, { item: InboxItem; expenseId?: string }>(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: ({ item }) => financeService.undoInboxItem(item.id),
            onSuccess: (_data, { item, expenseId }) => {
                returnInboxItem(queryClient, item);
                dropCachedExpense(queryClient, expenseId);
                refreshInbox(queryClient);
                invalidateDomain(queryClient, "expenses");
                invalidateDomain(queryClient, "cards");
                invalidateDomain(queryClient, "goals");
            },
        },
        queryClient,
    );
}

export interface ResolveInboxItemParams {
    id: string;
    reason: "discarded" | "duplicate" | "pending";
    /** With "pending": the item to show again at once. */
    item?: InboxItem;
}

/**
 * Optimistic mutation for resolving (discarding/ignoring/restoring) an inbox item.
 */
export function useResolveInboxItemMutation(options?: InboxMutationOptions) {
    const queryClient = useSafeQueryClient();

    return useMutation<
        void,
        Error,
        ResolveInboxItemParams,
        { removed: RemovedInboxItem | null }
    >(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: async ({ id, reason }) => {
                await financeService.resolveInboxItem(id, reason);
            },
            onMutate: async ({ id, reason }) => ({
                removed:
                    reason === "pending"
                        ? null
                        : await takeInboxItem(queryClient, id),
            }),
            onSuccess: (_data, { reason, item }) => {
                if (reason === "pending" && item)
                    returnInboxItem(queryClient, item);
            },
            onError: (_err, _vars, context) =>
                putInboxItemBack(queryClient, context?.removed),
            onSettled: () => {
                queryClient.invalidateQueries({ queryKey: keys.inbox.all });
            },
        },
        queryClient,
    );
}
