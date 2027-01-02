import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useCategoryArchivePlan } from "../useCategoryArchivePlan";
import {
    useArchiveCategoryMutation,
    useCategoriesQuery,
    useCategoryArchiveSupportQuery,
    useRestoreCategoryMutation,
} from "../finance/categories";
import { useRecurringItemsQuery } from "../finance/budget";
import { mockFinanceService } from "../../services/mockFinanceService";
import { getActiveArchive } from "../../lib/categoryArchives";
import { getCurrentMonth } from "../../lib/dateUtils";

describe("archiving a category from a screen (#513)", () => {
    beforeEach(() => mockFinanceService.resetData());
    afterEach(() => {
        vi.restoreAllMocks();
        mockFinanceService.resetData();
    });

    it("plans it, archives it, refreshes, and restores it", async () => {
        const { state } = mockFinanceService;
        const me = state.members[0].id;
        const food = state.categories.find((c) => c.name === "Food")!.id;
        const replacement = state.categories.find(
            (c) => c.name === "Buffer",
        )!.id;
        state.expenses = [];
        state.recurringItems = [
            {
                ...state.recurringItems[0],
                id: "r-1",
                type: "subscription",
                owner_id: me,
                category_id: food,
                end_date: null,
                is_active: true,
            } as (typeof state.recurringItems)[number],
        ];

        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        );
        const { result } = renderHook(
            () => ({
                plan: useCategoryArchivePlan(food, me).plan,
                supported: useCategoryArchiveSupportQuery().data,
                category: useCategoriesQuery().data?.find((c) => c.id === food),
                items: useRecurringItemsQuery().data,
                archive: useArchiveCategoryMutation(),
                restore: useRestoreCategoryMutation(),
            }),
            { wrapper },
        );

        await waitFor(() => expect(result.current.plan).not.toBeNull());
        expect(result.current.plan).toMatchObject({
            problem: null,
            fromMonth: getCurrentMonth(),
            startsThisMonth: true,
        });
        expect(result.current.plan!.recurringItems.map((r) => r.id)).toEqual([
            "r-1",
        ]);
        await waitFor(() => expect(result.current.supported).toBe(true));

        await act(() =>
            result.current.archive.mutateAsync({
                category_id: food,
                member_id: me,
                replacement_category_id: replacement,
            }),
        );
        // No manual refetch: every list catches up on its own
        await waitFor(() => {
            expect(
                getActiveArchive(result.current.category!, me),
            ).toBeDefined();
            expect(result.current.items![0].category_id).toBe(replacement);
            expect(result.current.plan!.problem).toBe("category_archived");
        });

        await act(() =>
            result.current.restore.mutateAsync({
                category_id: food,
                member_id: me,
            }),
        );
        await waitFor(() => expect(result.current.plan!.problem).toBeNull());
    });
});
