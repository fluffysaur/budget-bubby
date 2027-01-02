/** Your half of shared spends the other member paid (#514). */

import { useMemo } from "react";
import { useMutation, useQuery, type QueryClient } from "@tanstack/react-query";
import { financeService } from "../../services/financeService";
import { isOnline } from "../../services/offlineSyncQueue";
import { keys } from "../../lib/queryKeys";
import {
    addHalvesToSummary,
    categoriesToAskAbout,
    findHalvesToSort,
    supportsYourHalf,
} from "../../lib/inbox/yourHalf";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { useLoggedInMember } from "../useLoggedInMember";
import { useCategoriesQuery } from "./categories";
import { useInboxSummary } from "./inbox";
import { useInvalidateFinance, useSafeQueryClient } from "./shared";
import type {
    DeleteSharedCategoryRuleInput,
    Expense,
    InboxSummary,
    SetSharedCategoryRuleInput,
    SharedCategoryRule,
    SortSharedHalfInput,
} from "../../types/finance";

const NO_HALVES: Expense[] = [];
const STALE_MS = 30_000;

export interface HalvesToSort {
    /** False while the live DB lacks the migration, or for an unknown member. */
    supported: boolean;
    /** Spends waiting for the signed-in member, newest first, from any month. */
    halves: Expense[];
    isLoading: boolean;
    error: Error | null;
    /** Loads again whatever failed. */
    retry: () => void;
}

/** The cards: shared spends in a category the signed-in member doesn't have. */
export function useHalvesToSort(
    options: { enabled?: boolean } = {},
): HalvesToSort {
    const enabled = options.enabled ?? true;
    const queryClient = useSafeQueryClient();
    const { me } = useLoggedInMember();
    // Until it loads, whether the database supports this is unknown
    const household = useOptionalHousehold();
    const supported = supportsYourHalf(me);
    const categories = useCategoriesQuery({ enabled: enabled && supported });
    const categoryIds = useMemo(
        () => categoriesToAskAbout(categories.data ?? [], me?.id ?? ""),
        [categories.data, me?.id],
    );
    const memberId = me?.id ?? "";
    const since = me?.shared_sort_since ?? "";
    const spends = useQuery<Expense[]>(
        {
            queryKey: keys.sharedHalves.unsorted(memberId, since, categoryIds),
            queryFn: () =>
                financeService.getUnsortedHalves({
                    member_id: memberId,
                    since,
                    category_ids: categoryIds,
                }),
            enabled: enabled && supported && categoryIds.length > 0,
            staleTime: STALE_MS,
            refetchOnWindowFocus: true,
            refetchOnMount: true,
        },
        queryClient,
    );
    const halves = useMemo(
        () =>
            enabled && spends.data && categories.data
                ? findHalvesToSort(spends.data, categories.data, me)
                : NO_HALVES,
        [enabled, spends.data, categories.data, me],
    );
    return {
        supported,
        halves,
        isLoading:
            enabled &&
            (Boolean(household?.loading) ||
                (supported && (categories.isLoading || spends.isLoading))),
        error: categories.error ?? spends.error,
        retry: () => {
            if (categories.isError) void categories.refetch();
            if (spends.isError) void spends.refetch();
        },
    };
}

/**
 * Everything waiting in the signed-in member's Sort, for badges and counts:
 * captures and halves. Nothing until both are known, so a count never rises
 * just from loading.
 */
export function useSortSummary(): {
    data: InboxSummary | undefined;
    isPending: boolean;
} {
    const inbox = useInboxSummary();
    const { halves, isLoading } = useHalvesToSort();
    const { me } = useLoggedInMember();
    const memberId = me?.id ?? "";
    const data = useMemo(
        () =>
            inbox.data && !isLoading
                ? addHalvesToSummary(inbox.data, halves, memberId)
                : undefined,
        [inbox.data, isLoading, halves, memberId],
    );
    return { data, isPending: inbox.isPending || isLoading };
}

/** The member's remembered choices, to change or clear. */
export function useSharedCategoryRulesQuery(options?: { enabled?: boolean }) {
    const queryClient = useSafeQueryClient();
    const { me } = useLoggedInMember();
    return useQuery<SharedCategoryRule[]>(
        {
            queryKey: keys.sharedHalves.rules(me?.id ?? ""),
            queryFn: () => financeService.getSharedCategoryRules(me!.id),
            enabled: (options?.enabled ?? true) && supportsYourHalf(me),
        },
        queryClient,
    );
}

const unsortedKey = [...keys.sharedHalves.all, "unsorted"] as const;

/** Takes matching spends off the cached cards. Returns them, to put back. */
async function takeHalves(
    queryClient: QueryClient,
    isTaken: (expense: Expense) => boolean,
): Promise<Expense[]> {
    await queryClient.cancelQueries({ queryKey: unsortedKey });
    const taken = new Map<string, Expense>();
    queryClient.setQueriesData<Expense[]>({ queryKey: unsortedKey }, (old) =>
        old?.filter((e) => {
            if (!isTaken(e)) return true;
            taken.set(e.id, e);
            return false;
        }),
    );
    return [...taken.values()];
}

/** Only these: other cards may have been sorted in the meantime. */
function putHalvesBack(queryClient: QueryClient, halves: readonly Expense[]) {
    queryClient.setQueriesData<Expense[]>(
        { queryKey: unsortedKey },
        (old) =>
            old && [
                ...old,
                ...halves.filter((half) => !old.some((e) => e.id === half.id)),
            ],
    );
}

/**
 * Sorts one half; the card leaves at once and comes back if saving fails.
 * With `category_id: null` it undoes that: the spend is asked about again.
 */
export function useSortSharedHalfMutation(options?: { quiet?: boolean }) {
    const queryClient = useSafeQueryClient();
    const { invalidateExpenses } = useInvalidateFinance();
    return useMutation<Expense, Error, SortSharedHalfInput, Expense[]>(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: (input) => financeService.sortSharedHalf(input),
            onMutate: ({ expense_id, category_id }) =>
                category_id
                    ? takeHalves(queryClient, (e) => e.id === expense_id)
                    : [],
            onError: (_error, _input, taken) =>
                putHalvesBack(queryClient, taken ?? []),
            onSuccess: (expense, { category_id }) => {
                if (!category_id) putHalvesBack(queryClient, [expense]);
            },
            onSettled: () => {
                if (isOnline()) invalidateExpenses();
            },
        },
        queryClient,
    );
}

/**
 * "Always use Fun for Hobbies". Also sorts the halves still waiting in that
 * category; resolves to their ids, for undo.
 */
export function useSetSharedCategoryRuleMutation(options?: {
    quiet?: boolean;
}) {
    const queryClient = useSafeQueryClient();
    const { invalidateExpenses } = useInvalidateFinance();
    return useMutation<string[], Error, SetSharedCategoryRuleInput, Expense[]>(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: (input) => financeService.setSharedCategoryRule(input),
            onMutate: ({ source_category_id }) =>
                takeHalves(
                    queryClient,
                    (e) => e.category_id === source_category_id,
                ),
            onError: (_error, _input, taken) =>
                putHalvesBack(queryClient, taken ?? []),
            onSettled: () => {
                if (isOnline()) invalidateExpenses();
            },
        },
        queryClient,
    );
}

/** Asks again from the next spend on. What it sorted stays. */
export function useDeleteSharedCategoryRuleMutation(options?: {
    quiet?: boolean;
}) {
    const queryClient = useSafeQueryClient();
    return useMutation<void, Error, DeleteSharedCategoryRuleInput>(
        {
            networkMode: "always",
            meta: { skipErrorToast: options?.quiet },
            mutationFn: (input) =>
                financeService.deleteSharedCategoryRule(input),
            onSettled: () =>
                queryClient.invalidateQueries({
                    queryKey: keys.sharedHalves.all,
                }),
        },
        queryClient,
    );
}
