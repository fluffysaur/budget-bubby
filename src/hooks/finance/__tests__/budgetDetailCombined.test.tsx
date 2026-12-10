import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useBudgetDetailQuery } from "../budget";
import { financeService } from "../../../services/financeService";
import { keys } from "../../../lib/queryKeys";
import type { Expense, MonthlyBudgetDetail } from "../../../types/finance";

function makeMemberBudget(memberId: string, month: string): MonthlyBudgetDetail {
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

describe("useBudgetDetailQuery combined view", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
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
});
