import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, domAnimation } from "motion/react";
import { ExpensesPage } from "../ExpensesPage";
import { financeService } from "../../services/financeService";
import { keys } from "../../lib/queryKeys";
import * as householdModule from "../../context/HouseholdContext";
import * as dateUtils from "../../lib/dateUtils";
import type { Category, Expense, HouseholdMember } from "../../types/finance";

const MEMBERS: HouseholdMember[] = [
    {
        id: "m1",
        household_id: "hh-1",
        display_name: "Alex",
        role: "owner",
    },
];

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

const EXPENSES: Expense[] = [
    {
        id: "exp-nov",
        household_id: "hh-1",
        payer_id: "m1",
        category_id: "cat-food",
        date: "2026-11-10",
        item: "Tokyo Ramen",
        amount: 25,
        is_shared: false,
        split_ratio: 0.5,
        settled: false,
        tags: ["tokyo"],
    },
];

describe("ExpensesPage scoped expense queries", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(dateUtils, "getCurrentMonth").mockReturnValue("2026-11");
        vi.spyOn(householdModule, "useHousehold").mockReturnValue({
            perspective: "household",
            setPerspective: vi.fn(),
            members: MEMBERS,
            activeMember: null,
            currentMember: MEMBERS[0],
            theme: "light",
            toggleTheme: vi.fn(),
            isMockMode: true,
            overview: null,
            loading: false,
            refreshData: vi.fn(),
        });
        vi.spyOn(financeService, "getCategories").mockResolvedValue(CATEGORIES);
        vi.spyOn(financeService, "getRecurringItems").mockResolvedValue([]);
        vi.spyOn(financeService, "getGoals").mockResolvedValue([]);
        vi.spyOn(financeService, "getBaseProfiles").mockResolvedValue([]);
        vi.spyOn(financeService, "getBaseAllocations").mockResolvedValue([]);
        vi.spyOn(financeService, "getMonthlyBudgetHistory").mockResolvedValue(
            [],
        );
        vi.spyOn(financeService, "getSettleUps").mockResolvedValue({
            available: true,
            settleUps: [],
        });
        vi.spyOn(financeService, "getInboxSummary").mockResolvedValue({
            available: true,
            pendingCount: 0,
            pendingTotalSgd: 0,
            oldestCapturedAt: null,
        });
        vi.spyOn(financeService, "getMonthlyBudget").mockResolvedValue({
            budget: {
                id: "mb-1",
                household_id: "hh-1",
                owner_id: "m1",
                month: "2026-11",
                gross_salary: 5000,
                bonus: 0,
                cpf_deduction: 1000,
                taxes_deduction: 0,
                insurance_deduction: 0,
                after_deductions: 4000,
                is_locked: false,
            },
            categories: [],
            disposablePool: 4000,
            totalSpent: 25,
            totalRemaining: 3975,
            spendableAllocated: 1000,
            spendableSpent: 25,
            spendableRemaining: 975,
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("gates useAllExpensesQuery on isActive and queries the 6 trend months individually by month", async () => {
        const getExpensesSpy = vi
            .spyOn(financeService, "getExpenses")
            .mockResolvedValue(EXPENSES);

        const qc = new QueryClient({
            defaultOptions: {
                queries: { retry: false, staleTime: 5 * 60 * 1000 },
            },
        });

        const { rerender } = render(
            <LazyMotion features={domAnimation}>
                <QueryClientProvider client={qc}>
                    <ExpensesPage selectedMonth="2026-11" isActive={false} />
                </QueryClientProvider>
            </LazyMotion>,
        );

        await waitFor(() => {
            expect(screen.getByText("Tokyo Ramen")).toBeInTheDocument();
        });

        // When inactive, useAllExpensesQuery is disabled while scoped month queries cover stats & trends
        expect(qc.getQueryState(keys.expenses.every)?.dataUpdatedAt).toBe(0);
        expect(qc.getQueryState(keys.expenses.every)?.fetchStatus).toBe("idle");
        for (const m of [
            "2026-06",
            "2026-07",
            "2026-08",
            "2026-09",
            "2026-10",
            "2026-11",
        ]) {
            expect(getExpensesSpy).toHaveBeenCalledWith({ month: m });
        }
        expect(getExpensesSpy).not.toHaveBeenCalledWith();
        expect(getExpensesSpy).not.toHaveBeenCalledWith(undefined);

        rerender(
            <LazyMotion features={domAnimation}>
                <QueryClientProvider client={qc}>
                    <ExpensesPage selectedMonth="2026-11" isActive={true} />
                </QueryClientProvider>
            </LazyMotion>,
        );

        await waitFor(() => {
            expect(
                qc.getQueryState(keys.expenses.every)?.dataUpdatedAt,
            ).toBeGreaterThan(0);
        });
    });
});
