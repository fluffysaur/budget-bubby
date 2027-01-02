/** accounts hooks. */

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { financeService } from "../../services/financeService";
import { keys } from "../../lib/queryKeys";
import type {
    Perspective,
    Account,
    AccountSnapshot,
    AccountSnapshotUpdate,
    CloseAccountInput,
} from "../../types/finance";
import { useSafeQueryClient, useInvalidateFinance } from "./shared";
import { applySubsetOrder } from "../../lib/accountOrder";
import { isBackdated } from "../../lib/accountSnapshots";
import type { QueryClient } from "@tanstack/react-query";

/** Cached snapshots for one account, from any loaded snapshots query. */
function cachedSnapshotsFor(
    queryClient: QueryClient,
    accountId: string,
): AccountSnapshot[] {
    for (const [, data] of queryClient.getQueriesData<AccountSnapshot[]>({
        queryKey: keys.accounts.snapshotsAll,
    })) {
        if (data) return data.filter((s) => s.account_id === accountId);
    }
    return [];
}

/** Includes closed accounts: use `openAccounts()` for lists and pickers. */
export function useAccountsQuery(perspective?: Perspective) {
    return useQuery<Account[]>({
        queryKey: keys.accounts.list(perspective),
        queryFn: () => financeService.getAccounts(perspective || "household"),
        placeholderData: keepPreviousData,
    });
}

/** Balance snapshots for every account visible in the perspective (net-worth history). */
export function useAccountSnapshotsQuery(perspective?: Perspective) {
    const queryClient = useSafeQueryClient();
    return useQuery<AccountSnapshot[]>(
        {
            queryKey: keys.accounts.snapshots(perspective),
            queryFn: () =>
                financeService.getAllAccountSnapshots(
                    perspective || "household",
                ),
            placeholderData: keepPreviousData,
        },
        queryClient,
    );
}

/**
 * Optimistic mutation for updating a single account's balance across all perspective queries.
 */
export function useUpdateAccountBalanceMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();

    return useMutation<
        Account,
        Error,
        {
            accountId: string;
            newBalance: number;
            notes?: string;
            snapshotDate?: string;
        },
        {
            previousAccountQueries: [
                readonly unknown[],
                Account[] | undefined,
            ][];
        }
    >(
        {
            networkMode: "always",
            mutationFn: ({ accountId, newBalance, notes, snapshotDate }) =>
                financeService.updateAccountBalance(
                    accountId,
                    newBalance,
                    notes,
                    snapshotDate,
                ),
            onMutate: async ({ accountId, newBalance, snapshotDate }) => {
                await queryClient.cancelQueries({
                    queryKey: keys.accounts.all,
                });
                const previousAccountQueries = queryClient.getQueriesData<
                    Account[]
                >({
                    queryKey: keys.accounts.all,
                });
                // A past-date entry leaves the live balance alone.
                if (
                    snapshotDate &&
                    isBackdated(
                        snapshotDate,
                        cachedSnapshotsFor(queryClient, accountId),
                    )
                ) {
                    return { previousAccountQueries };
                }
                const nowIso = new Date().toISOString();
                for (const [key] of previousAccountQueries) {
                    queryClient.setQueryData<Account[]>(key, (old) =>
                        old
                            ? old.map((acc) =>
                                  acc.id === accountId
                                      ? {
                                            ...acc,
                                            balance: newBalance,
                                            updated_at: nowIso,
                                        }
                                      : acc,
                              )
                            : old,
                    );
                }
                return { previousAccountQueries };
            },
            onError: (_err, _vars, context) => {
                if (context?.previousAccountQueries) {
                    for (const [
                        key,
                        oldData,
                    ] of context.previousAccountQueries) {
                        queryClient.setQueryData(key, oldData);
                    }
                }
            },
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/**
 * Optimistic mutation for bulk updating account balances.
 */
export function useBulkUpdateAccountBalancesMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();

    return useMutation<
        Account[],
        Error,
        {
            updates: Array<{
                accountId?: string;
                id?: string;
                balance?: number;
                newBalance?: number;
                current_balance?: number;
                notes?: string | null;
            }>;
            snapshotDate?: string;
        },
        {
            previousAccountQueries: [
                readonly unknown[],
                Account[] | undefined,
            ][];
        }
    >(
        {
            networkMode: "always",
            mutationFn: ({ updates, snapshotDate }) =>
                financeService.bulkUpdateAccountBalances(
                    updates.map((u) => ({
                        accountId: u.accountId ?? u.id ?? "",
                        balance:
                            u.newBalance ?? u.balance ?? u.current_balance ?? 0,
                        newBalance:
                            u.newBalance ?? u.balance ?? u.current_balance ?? 0,
                        notes: u.notes,
                    })),
                    snapshotDate ?? new Date().toISOString().slice(0, 10),
                ),
            onMutate: async ({ updates, snapshotDate }) => {
                await queryClient.cancelQueries({
                    queryKey: keys.accounts.all,
                });
                const previousAccountQueries = queryClient.getQueriesData<
                    Account[]
                >({
                    queryKey: keys.accounts.all,
                });
                const balanceMap = new Map(
                    updates
                        .map(
                            (u) =>
                                [
                                    u.accountId ?? u.id ?? "",
                                    u.newBalance ??
                                        u.balance ??
                                        u.current_balance ??
                                        0,
                                ] as const,
                        )
                        // A past-date entry leaves the live balance alone.
                        .filter(
                            ([id]) =>
                                !snapshotDate ||
                                !isBackdated(
                                    snapshotDate,
                                    cachedSnapshotsFor(queryClient, id),
                                ),
                        ),
                );
                const nowIso = new Date().toISOString();
                for (const [key] of previousAccountQueries) {
                    queryClient.setQueryData<Account[]>(key, (old) =>
                        old
                            ? old.map((acc) =>
                                  balanceMap.has(acc.id)
                                      ? {
                                            ...acc,
                                            balance: balanceMap.get(acc.id)!,
                                            updated_at: nowIso,
                                        }
                                      : acc,
                              )
                            : old,
                    );
                }
                return { previousAccountQueries };
            },
            onError: (_err, _vars, context) => {
                if (context?.previousAccountQueries) {
                    for (const [
                        key,
                        oldData,
                    ] of context.previousAccountQueries) {
                        queryClient.setQueryData(key, oldData);
                    }
                }
            },
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/**
 * Optimistic mutation for creating an account.
 */
export function useCreateAccountMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();

    return useMutation<
        Account,
        Error,
        Parameters<typeof financeService.createAccount>[0]
    >(
        {
            networkMode: "always",
            mutationFn: (input) => financeService.createAccount(input),
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/**
 * Optimistic mutation for updating account metadata (name, type, etc.).
 */
export function useUpdateAccountMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();

    return useMutation<
        Account,
        Error,
        {
            id: string;
            updates: Parameters<typeof financeService.updateAccount>[1];
        },
        {
            previousAccountQueries: [
                readonly unknown[],
                Account[] | undefined,
            ][];
        }
    >(
        {
            networkMode: "always",
            mutationFn: ({ id, updates }) =>
                financeService.updateAccount(id, updates),
            onMutate: async ({ id, updates }) => {
                await queryClient.cancelQueries({
                    queryKey: keys.accounts.all,
                });
                const previousAccountQueries = queryClient.getQueriesData<
                    Account[]
                >({
                    queryKey: keys.accounts.all,
                });
                for (const [key] of previousAccountQueries) {
                    queryClient.setQueryData<Account[]>(key, (old) =>
                        old
                            ? old.map((acc) =>
                                  acc.id === id ? { ...acc, ...updates } : acc,
                              )
                            : old,
                    );
                }
                return { previousAccountQueries };
            },
            onError: (_err, _vars, context) => {
                if (context?.previousAccountQueries) {
                    for (const [
                        key,
                        oldData,
                    ] of context.previousAccountQueries) {
                        queryClient.setQueryData(key, oldData);
                    }
                }
            },
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/**
 * Optimistic mutation for deleting an account.
 */
export function useDeleteAccountMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();

    return useMutation<
        void,
        Error,
        string,
        {
            previousAccountQueries: [
                readonly unknown[],
                Account[] | undefined,
            ][];
        }
    >(
        {
            networkMode: "always",
            mutationFn: (id) => financeService.deleteAccount(id),
            onMutate: async (id) => {
                await queryClient.cancelQueries({
                    queryKey: keys.accounts.all,
                });
                const previousAccountQueries = queryClient.getQueriesData<
                    Account[]
                >({
                    queryKey: keys.accounts.all,
                });
                for (const [key] of previousAccountQueries) {
                    queryClient.setQueryData<Account[]>(key, (old) =>
                        old ? old.filter((acc) => acc.id !== id) : old,
                    );
                }
                return { previousAccountQueries };
            },
            onError: (_err, _id, context) => {
                if (context?.previousAccountQueries) {
                    for (const [
                        key,
                        oldData,
                    ] of context.previousAccountQueries) {
                        queryClient.setQueryData(key, oldData);
                    }
                }
            },
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/** Closing stays hidden (accounts and cards) until the migration is applied. */
export function useClosingSupportQuery(options?: { enabled?: boolean }) {
    const queryClient = useSafeQueryClient();
    return useQuery<boolean>(
        {
            queryKey: keys.accounts.closingSupport,
            queryFn: () => financeService.supportsClosing(),
            enabled: options?.enabled ?? true,
        },
        queryClient,
    );
}

/** Closes an account, moving what's left. Waits for the save: it moves money. */
export function useCloseAccountMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();
    return useMutation<Account, Error, { id: string } & CloseAccountInput>(
        {
            networkMode: "always",
            mutationFn: ({ id, moveTo }) =>
                financeService.closeAccount(id, { moveTo }),
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/** Brings a closed account back at S$0. */
export function useReopenAccountMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();
    return useMutation<Account, Error, string>(
        {
            networkMode: "always",
            mutationFn: (id) => financeService.reopenAccount(id),
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/**
 * Optimistic mutation for reordering the accounts of one type group.
 */
export function useReorderAccountsMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();

    return useMutation<
        void,
        Error,
        string[],
        {
            previousAccountQueries: [
                readonly unknown[],
                Account[] | undefined,
            ][];
        }
    >(
        {
            networkMode: "always",
            // Run one at a time: each save reads the current order, so
            // overlapping saves could leave duplicate positions.
            scope: { id: "reorder-accounts" },
            mutationFn: (ids) => financeService.reorderAccounts(ids),
            onMutate: async (ids) => {
                await queryClient.cancelQueries({
                    queryKey: keys.accounts.all,
                });
                const previousAccountQueries = queryClient.getQueriesData<
                    Account[]
                >({
                    queryKey: keys.accounts.all,
                });
                for (const [key] of previousAccountQueries) {
                    queryClient.setQueryData<Account[]>(key, (old) =>
                        old ? applySubsetOrder(old, ids) : old,
                    );
                }
                return { previousAccountQueries };
            },
            onError: (_err, _ids, context) => {
                for (const [key, oldData] of context?.previousAccountQueries ??
                    []) {
                    queryClient.setQueryData(key, oldData);
                }
            },
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/** Edits one balance snapshot (date and/or balance). */
export function useUpdateAccountSnapshotMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();
    return useMutation<
        AccountSnapshot,
        Error,
        { snapshotId: string; updates: AccountSnapshotUpdate }
    >(
        {
            networkMode: "always",
            mutationFn: ({ snapshotId, updates }) =>
                financeService.updateAccountSnapshot(snapshotId, updates),
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}

/** Deletes one balance snapshot. */
export function useDeleteAccountSnapshotMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateAccounts } = useInvalidateFinance();
    return useMutation<void, Error, string>(
        {
            networkMode: "always",
            mutationFn: (snapshotId) =>
                financeService.deleteAccountSnapshot(snapshotId),
            onSettled: () => {
                invalidateAccounts();
            },
        },
        queryClient,
    );
}
