import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useMonthEndSurplus } from "../useMonthEndSurplus";
import { financeService } from "../../services/financeService";
import { keys } from "../../lib/queryKeys";
import * as householdModule from "../../context/HouseholdContext";
import type { Category, Expense, MonthlyBudgetHistoryRow } from "../../types/finance";

const CATEGORIES: Category[] = [
    {
        id: "cat-food",
        household_id: "hh-1",
        name: "Food",
        group: "spendable",
        color: "#10b981",
        icon: "utensils",
        is_system: true,
    },
];

const LAST_MONTH_HISTORY: MonthlyBudgetHistoryRow[] = [
    {
        budget: {
            id: "mb-last",
            household_id: "hh-1",
            owner_id: "mem-1",
            month: "2026-10",
            gross_salary: 5000,
            bonus: 0,
            cpf_deduction: 1000,
            taxes_deduction: 0,
            insurance_deduction: 0,
            after_deductions: 4000,
            is_locked: true,
        },
        categories: [
            {
                id: "mbc-1",
                monthly_budget_id: "mb-last",
                category_id: "cat-food",
                percentage: 0.25,
                allocated_amount: 1000,
            },
        ],
    },
];

const LAST_MONTH_EXPENSE: Expense = {
    id: "exp-oct",
    household_id: "hh-1",
    payer_id: "mem-1",
    category_id: "cat-food",
    date: "2026-10-12",
    item: "Dinner",
    amount: 200,
    is_shared: false,
    split_ratio: 0.5,
    settled: false,
};

describe("useMonthEndSurplus", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("queries only lastMonth instead of useAllExpensesQuery", async () => {
        vi.spyOn(householdModule, "useOptionalHousehold").mockReturnValue({
            perspective: "household",
            setPerspective: vi.fn(),
            members: [
                {
                    id: "mem-1",
                    household_id: "hh-1",
                    display_name: "Alex",
                    role: "owner",
                },
            ],
            activeMember: null,
            currentMember: null,
            theme: "light",
            toggleTheme: vi.fn(),
            isMockMode: true,
            overview: null,
            loading: false,
            refreshData: vi.fn(),
        });

        const getExpensesSpy = vi
            .spyOn(financeService, "getExpenses")
            .mockResolvedValue([LAST_MONTH_EXPENSE]);
        vi.spyOn(financeService, "getCategories").mockResolvedValue(CATEGORIES);
        vi.spyOn(financeService, "getRecurringItems").mockResolvedValue([]);
        vi.spyOn(financeService, "getMonthlyBudgetHistory").mockResolvedValue(
            LAST_MONTH_HISTORY,
        );

        const qc = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={qc}>{children}</QueryClientProvider>
        );

        const { result } = renderHook(() => useMonthEndSurplus("2026-11"), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.settled).toBe(true);
        });

        expect(result.current.pending).toBe(true);
        expect(getExpensesSpy).toHaveBeenCalledTimes(1);
        expect(getExpensesSpy).toHaveBeenCalledWith({ month: "2026-10" });
        expect(qc.getQueryState(keys.expenses.every)).toBeUndefined();
    });
});
