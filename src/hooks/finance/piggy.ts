/** Piggy Bank savings jars & coin drop React Query hooks. */

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { financeService } from "../../services/financeService";
import { keys } from "../../lib/queryKeys";
import type {
    AddPiggyCoinInput,
    CreatePiggyBankInput,
    PiggyBanksResult,
    UpdatePiggyBankInput,
} from "../../types/finance";
import { useInvalidateFinance, useSafeQueryClient } from "./shared";

export function usePiggyBanksQuery() {
    const queryClient = useSafeQueryClient();
    return useQuery<PiggyBanksResult>(
        {
            queryKey: keys.piggy.all,
            queryFn: () => financeService.getPiggyBanks(),
            placeholderData: keepPreviousData,
        },
        queryClient,
    );
}

export function useCreatePiggyMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidatePiggy } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (input: CreatePiggyBankInput) =>
                financeService.createPiggyBank(input),
            onSuccess: () => invalidatePiggy(),
        },
        queryClient,
    );
}

export function useUpdatePiggyMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidatePiggy } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: ({
                id,
                updates,
            }: {
                id: string;
                updates: UpdatePiggyBankInput;
            }) => financeService.updatePiggyBank(id, updates),
            onSuccess: () => invalidatePiggy(),
        },
        queryClient,
    );
}

export function useDeletePiggyMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidatePiggy } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (id: string) => financeService.deletePiggyBank(id),
            onSuccess: () => invalidatePiggy(),
        },
        queryClient,
    );
}

export function useAddPiggyCoinMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidatePiggy, invalidateExpenses } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (input: AddPiggyCoinInput) =>
                financeService.addPiggyCoin(input),
            onSuccess: () => {
                invalidatePiggy();
                invalidateExpenses();
            },
        },
        queryClient,
    );
}

export function useDeletePiggyCoinMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidatePiggy, invalidateExpenses } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: (id: string) => financeService.deletePiggyCoin(id),
            onSuccess: () => {
                invalidatePiggy();
                invalidateExpenses();
            },
        },
        queryClient,
    );
}

export function useSmashPiggyMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidatePiggy, invalidateBudget } = useInvalidateFinance();
    return useMutation(
        {
            mutationFn: ({
                id,
                smashedBy,
                month,
            }: {
                id: string;
                smashedBy: string | null;
                month?: string;
            }) => financeService.smashPiggyBank(id, smashedBy, month),
            onSuccess: () => {
                invalidatePiggy();
                invalidateBudget();
            },
        },
        queryClient,
    );
}
