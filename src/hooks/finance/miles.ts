/** Miles tracker, transfer log, and miles goals hooks. */

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { financeService } from "../../services/financeService";
import { keys } from "../../lib/queryKeys";
import type {
    BulkMilesBalanceUpdateItem,
    CreateMilesGoalInput,
    CreateMilesPoolInput,
    CreateMilesTransferInput,
    MilesGoalsResult,
    MilesPoolsResult,
    MilesTransfersResult,
    UpdateMilesGoalInput,
    UpdateMilesPoolInput,
} from "../../types/finance";
import { useInvalidateFinance, useSafeQueryClient } from "./shared";

export function useMilesPoolsQuery() {
    const queryClient = useSafeQueryClient();
    return useQuery<MilesPoolsResult>(
        {
            queryKey: keys.miles.pools,
            queryFn: () => financeService.getMilesPools(),
            placeholderData: keepPreviousData,
        },
        queryClient,
    );
}

export function useMilesTransfersQuery() {
    const queryClient = useSafeQueryClient();
    return useQuery<MilesTransfersResult>(
        {
            queryKey: keys.miles.transfers,
            queryFn: () => financeService.getMilesTransfers(),
            placeholderData: keepPreviousData,
        },
        queryClient,
    );
}

export function useMilesGoalsQuery() {
    const queryClient = useSafeQueryClient();
    return useQuery<MilesGoalsResult>(
        {
            queryKey: keys.miles.goals,
            queryFn: () => financeService.getMilesGoals(),
            placeholderData: keepPreviousData,
        },
        queryClient,
    );
}

export function useAddMilesPoolMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (input: CreateMilesPoolInput) =>
                financeService.addMilesPool(input),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useUpdateMilesPoolMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: ({
                id,
                updates,
            }: {
                id: string;
                updates: UpdateMilesPoolInput;
            }) => financeService.updateMilesPool(id, updates),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useBulkUpdateMilesBalancesMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (updates: BulkMilesBalanceUpdateItem[]) =>
                financeService.bulkUpdateMilesBalances(updates),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useDeleteMilesPoolMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (id: string) => financeService.deleteMilesPool(id),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useLogMilesTransferMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (input: CreateMilesTransferInput) =>
                financeService.logMilesTransfer(input),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useDeleteMilesTransferMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (id: string) => financeService.deleteMilesTransfer(id),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useAddMilesGoalMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (input: CreateMilesGoalInput) =>
                financeService.addMilesGoal(input),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useUpdateMilesGoalMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: ({
                id,
                updates,
            }: {
                id: string;
                updates: UpdateMilesGoalInput;
            }) => financeService.updateMilesGoal(id, updates),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}

export function useDeleteMilesGoalMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateMiles } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (id: string) => financeService.deleteMilesGoal(id),
            onSuccess: () => invalidateMiles(),
        },
        queryClient,
    );
}
