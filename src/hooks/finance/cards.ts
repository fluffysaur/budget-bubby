/** cards hooks. */

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { financeService } from "../../services/financeService";
import { keys } from "../../lib/queryKeys";
import type {
    CreditCard,
    CreditCardStatement,
    DailyCheckin,
} from "../../types/finance";
import { useInvalidateFinance, useSafeQueryClient } from "./shared";

/** Includes closed cards: use `openCards()` for lists and pickers. */
export function useCreditCardsQuery() {
    const queryClient = useSafeQueryClient();
    return useQuery<CreditCard[]>(
        {
            queryKey: keys.cards.all,
            queryFn: () => financeService.getCreditCards(),
        },
        queryClient,
    );
}

/** Closes a card. Its unpaid statements are still owed. */
export function useCloseCreditCardMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateCreditCards } = useInvalidateFinance();
    return useMutation<CreditCard, Error, string>(
        {
            networkMode: "always",
            mutationFn: (id) => financeService.closeCreditCard(id),
            onSettled: () => {
                invalidateCreditCards();
            },
        },
        queryClient,
    );
}

export function useReopenCreditCardMutation() {
    const queryClient = useSafeQueryClient();
    const { invalidateCreditCards } = useInvalidateFinance();
    return useMutation<CreditCard, Error, string>(
        {
            networkMode: "always",
            mutationFn: (id) => financeService.reopenCreditCard(id),
            onSettled: () => {
                invalidateCreditCards();
            },
        },
        queryClient,
    );
}

export function useCreditCardStatementsQuery(month?: string) {
    const queryClient = useSafeQueryClient();
    return useQuery<CreditCardStatement[]>(
        {
            queryKey: keys.cards.statements(month),
            queryFn: () => financeService.getCreditCardStatements(month),
            placeholderData: keepPreviousData,
        },
        queryClient,
    );
}

export function useDailyCheckinsQuery(memberId?: string) {
    const queryClient = useSafeQueryClient();
    return useQuery<DailyCheckin[]>(
        {
            queryKey: keys.dailyCheckins.list(memberId),
            queryFn: () => financeService.getDailyCheckins(memberId),
            placeholderData: keepPreviousData,
        },
        queryClient,
    );
}
