import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    QueryClient,
    QueryClientProvider,
    onlineManager,
} from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useBudgetDetailQuery } from "../budget";
import { financeService } from "../../../services/financeService";
import { keys } from "../../../lib/queryKeys";
import { createAppQueryClient } from "../../../lib/queryClient";
import type { Expense, MonthlyBudgetDetail } from "../../../types/finance";

function makeMemberBudget(
    memberId: string,
    month: string,
): MonthlyBudgetDetail {
    return {
        budget: {
            id: `mb-${memberId}`,
            household_id: "hh-1",
            owner_id: memberId,
            month,
            gross_salary: 5000,
            bonus: 0,
            cpf_deduction: 1000,
            taxes_deduction: 0,
            insurance_deduction: 0,
            after_deductions: 4000,
            is_locked: false,
        },
        categories: [
            {
                id: `bc-${memberId}`,
                monthly_budget_id: `mb-${memberId}`,
                category_id: "cat-food",
                percentage: 0.25,
                allocated_amount: 1000,
                actualSpent: 100,
                remaining: 900,
                category: {
                    id: "cat-food",
                    household_id: "hh-1",
                    name: "Food",
                    group: "spendable",
                    color: "#10b981",
                    icon: "utensils",
                    is_system: true,
                },
            },
        ],
        disposablePool: 4000,
        totalSpent: 100,
        totalRemaining: 3900,
        spendableAllocated: 1000,
        spendableSpent: 100,
        spendableRemaining: 900,
    };
}

function makeExpense(id: string): Expense {
    return {
        id,
        household_id: "hh-1",
        payer_id: "m1",
        category_id: "cat-food",
        date: "2026-11-05",
        item: "Lunch",
        amount: 20,
        is_shared: false,
        split_ratio: 0.5,
        settled: false,
    };
}

const monthKey = keys.expenses.list({ month: "2026-11" });

/** Cached spends older than the app's 5 minute stale time. */
function seedStaleExpenses(qc: QueryClient, expenses: Expense[]) {
    qc.setQueryData(monthKey, expenses, {
        updatedAt: Date.now() - 6 * 60 * 1000,
    });
}

function mockMemberBudgets() {
    return vi
        .spyOn(financeService, "getMonthlyBudget")
        .mockImplementation(async (month, memberId) =>
            makeMemberBudget(memberId ?? "m1", month),
        );
}

function renderCombined(qc: QueryClient) {
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    return renderHook(
        () =>
            useBudgetDetailQuery("2026-11", "household", undefined, [
                "m1",
                "m2",
            ]),
        { wrapper },
    );
}

describe("useBudgetDetailQuery combined view", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        onlineManager.setOnline(true);
    });

    it("fetches month expenses once and passes them to each member getMonthlyBudget call", async () => {
        const monthExpenses: Expense[] = [
            {
                id: "exp-1",
                household_id: "hh-1",
                payer_id: "m1",
                category_id: "cat-food",
                date: "2026-11-05",
                item: "Lunch",
                amount: 20,
                is_shared: false,
                split_ratio: 0.5,
                settled: false,
            },
        ];

        const getExpensesSpy = vi
            .spyOn(financeService, "getExpenses")
            .mockResolvedValue(monthExpenses);
        const getMonthlyBudgetSpy = vi
            .spyOn(financeService, "getMonthlyBudget")
            .mockImplementation(async (month, memberId) =>
                makeMemberBudget(memberId ?? "m1", month),
            );

        const qc = new QueryClient({
            defaultOptions: {
                queries: {
                    retry: false,
                    staleTime: 5 * 60 * 1000,
                },
            },
        });
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={qc}>{children}</QueryClientProvider>
        );

        const { result } = renderHook(
            () =>
                useBudgetDetailQuery("2026-11", "household", undefined, [
                    "m1",
                    "m2",
                ]),
            { wrapper },
        );

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(getExpensesSpy).toHaveBeenCalledTimes(1);
        expect(getExpensesSpy).toHaveBeenCalledWith({ month: "2026-11" });
        expect(getMonthlyBudgetSpy).toHaveBeenCalledTimes(2);
        expect(getMonthlyBudgetSpy).toHaveBeenNthCalledWith(
            1,
            "2026-11",
            "m1",
            { expenses: monthExpenses },
        );
        expect(getMonthlyBudgetSpy).toHaveBeenNthCalledWith(
            2,
            "2026-11",
            "m2",
            { expenses: monthExpenses },
        );
        expect(
            qc.getQueryData(keys.expenses.list({ month: "2026-11" })),
        ).toEqual(monthExpenses);
        expect(result.current.data?.spendableAllocated).toBe(2000);
    });

    it("computes from newly fetched spends when the cached ones are stale", async () => {
        const fresh = [makeExpense("old"), makeExpense("new")];
        const getExpensesSpy = vi
            .spyOn(financeService, "getExpenses")
            .mockResolvedValue(fresh);
        const getMonthlyBudgetSpy = mockMemberBudgets();
        const qc = createAppQueryClient();
        seedStaleExpenses(qc, [makeExpense("old")]);

        const { result } = renderCombined(qc);
        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(getExpensesSpy).toHaveBeenCalledTimes(1);
        expect(getMonthlyBudgetSpy).toHaveBeenCalledWith("2026-11", "m1", {
            expenses: fresh,
        });
    });

    it("reuses fresh cached spends without fetching again", async () => {
        const cached = [makeExpense("old")];
        const getExpensesSpy = vi.spyOn(financeService, "getExpenses");
        const getMonthlyBudgetSpy = mockMemberBudgets();
        const qc = createAppQueryClient();
        qc.setQueryData(monthKey, cached);

        const { result } = renderCombined(qc);
        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(getExpensesSpy).not.toHaveBeenCalled();
        expect(getMonthlyBudgetSpy).toHaveBeenCalledWith("2026-11", "m1", {
            expenses: cached,
        });
    });

    it("joins a spends fetch that is already in flight", async () => {
        const fresh = [makeExpense("new")];
        let resolve: (value: Expense[]) => void = () => {};
        const getExpensesSpy = vi
            .spyOn(financeService, "getExpenses")
            .mockImplementation(
                () => new Promise<Expense[]>((r) => (resolve = r)),
            );
        const getMonthlyBudgetSpy = mockMemberBudgets();
        const qc = createAppQueryClient();
        seedStaleExpenses(qc, [makeExpense("old")]);
        const inFlight = qc.fetchQuery({
            queryKey: monthKey,
            queryFn: () => financeService.getExpenses({ month: "2026-11" }),
        });

        const { result } = renderCombined(qc);
        await waitFor(() => expect(result.current.isFetching).toBe(true));
        resolve(fresh);
        await inFlight;
        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(getExpensesSpy).toHaveBeenCalledTimes(1);
        expect(getMonthlyBudgetSpy).toHaveBeenCalledWith("2026-11", "m1", {
            expenses: fresh,
        });
    });

    it("falls back to the cached spends at once when the connection drops mid-fetch", async () => {
        const cached = [makeExpense("old")];
        vi.spyOn(financeService, "getExpenses").mockImplementation(async () => {
            // A paused retry would hold the budget until the app is back online
            onlineManager.setOnline(false);
            throw new TypeError("Failed to fetch");
        });
        const getMonthlyBudgetSpy = mockMemberBudgets();
        const qc = createAppQueryClient();
        seedStaleExpenses(qc, cached);

        const { result } = renderCombined(qc);
        await waitFor(() => expect(result.current.isSuccess).toBe(true));

        expect(getMonthlyBudgetSpy).toHaveBeenCalledWith("2026-11", "m1", {
            expenses: cached,
        });
    });
});
