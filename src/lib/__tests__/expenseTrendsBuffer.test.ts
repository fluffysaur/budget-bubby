import { describe, it, expect } from "vitest";
import { calculateExpenseTrends } from "../financialFormulas";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    Expense,
    MonthlyBudgetHistoryRow,
} from "../../types/finance";

const CATEGORIES: Category[] = [
    {
        id: "cat-food",
        household_id: "hh-1",
        name: "Food",
        color: "#FBBF24",
        icon: "Utensils",
        is_system: false,
        group: "spendable",
    },
    {
        id: "cat-buffer",
        household_id: "hh-1",
        name: "Buffer",
        color: "#94A3B8",
        icon: "Shield",
        is_system: false,
        group: "spendable",
    },
];

function makeExpense(
    id: string,
    date: string,
    categoryId: string,
    amount: number,
): Expense {
    return {
        id,
        household_id: "hh-1",
        payer_id: "m1",
        category_id: categoryId,
        amount,
        item: `Item ${id}`,
        date,
        is_shared: false,
        split_ratio: 0.5,
        settled: false,
        created_at: `${date}T12:00:00Z`,
    };
}

describe("calculateExpenseTrends Buffer overage absorption", () => {
    it("includes covered overages in Buffer average and current month without double-counting totals", () => {
        const expenses: Expense[] = [
            // Past month 1 (2026-10): Food spent 600 vs 500 cap (100 overage absorbed), Buffer direct 20 => Buffer effective 120
            makeExpense("e1", "2026-10-10", "cat-food", 600),
            makeExpense("e2", "2026-10-12", "cat-buffer", 20),
            // Past month 2 (2026-11): Food spent 540 vs 500 cap (40 overage absorbed), Buffer direct 0 => Buffer effective 40
            makeExpense("e3", "2026-11-10", "cat-food", 540),
            // Current month (2026-12): Food spent 580 vs 500 cap (80 overage absorbed), Buffer direct 10 => Buffer effective 90
            makeExpense("e4", "2026-12-05", "cat-food", 580),
            makeExpense("e5", "2026-12-06", "cat-buffer", 10),
        ];

        const budgetHistory: MonthlyBudgetHistoryRow[] = [
            {
                budget: {
                    id: "mb-oct",
                    household_id: "hh-1",
                    owner_id: "m1",
                    month: "2026-10",
                    gross_salary: 5000,
                    bonus: 0,
                    cpf_deduction: 1000,
                    taxes_deduction: 0,
                    insurance_deduction: 0,
                    after_deductions: 4000,
                    is_locked: false,
                    created_at: "2026-10-01T00:00:00Z",
                },
                categories: [
                    {
                        id: "mbc-oct-1",
                        monthly_budget_id: "mb-oct",
                        category_id: "cat-food",
                        percentage: 0.125,
                        allocated_amount: 500,
                    },
                    {
                        id: "mbc-oct-2",
                        monthly_budget_id: "mb-oct",
                        category_id: "cat-buffer",
                        percentage: 0.05,
                        allocated_amount: 200,
                    },
                ],
            },
            {
                budget: {
                    id: "mb-nov",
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
                    created_at: "2026-11-01T00:00:00Z",
                },
                categories: [
                    {
                        id: "mbc-nov-1",
                        monthly_budget_id: "mb-nov",
                        category_id: "cat-food",
                        percentage: 0.125,
                        allocated_amount: 500,
                    },
                    {
                        id: "mbc-nov-2",
                        monthly_budget_id: "mb-nov",
                        category_id: "cat-buffer",
                        percentage: 0.05,
                        allocated_amount: 200,
                    },
                ],
            },
        ];

        // Current month uses base fallback (no mb-dec row) -> Food 500, Buffer 200
        const baseProfiles: BaseBudgetProfile[] = [
            {
                id: "bp-1",
                household_id: "hh-1",
                owner_id: "m1",
                gross_salary: 5000,
                cpf_employee_rate: 0.2,
                tithing_enabled: false,
                updated_at: "2026-01-01T00:00:00Z",
            },
        ];
        const baseAllocations: BaseProfileAllocation[] = [
            {
                id: "ba-1",
                profile_id: "bp-1",
                category_id: "cat-food",
                target_percentage: 0.125, // 4000 * 0.125 = 500
            },
            {
                id: "ba-2",
                profile_id: "bp-1",
                category_id: "cat-buffer",
                target_percentage: 0.05, // 4000 * 0.05 = 200
            },
        ];

        const summary = calculateExpenseTrends(
            expenses,
            CATEGORIES,
            [],
            "household",
            undefined,
            "2026-12",
            6,
            {
                budgetHistory,
                baseProfiles,
                baseAllocations,
            },
        );

        const bufferMetric = summary.categoryAverages.find(
            (c) => c.categoryId === "cat-buffer",
        );
        const foodMetric = summary.categoryAverages.find(
            (c) => c.categoryId === "cat-food",
        );

        // Buffer past months: Oct (20 + 100 = 120), Nov (0 + 40 = 40) -> avg = (120 + 40) / 2 = 80
        // Buffer current month (Dec): 10 direct + 80 absorbed = 90
        expect(bufferMetric?.averageMonthly).toBe(80);
        expect(bufferMetric?.currentMonth).toBe(90);

        // Food retains raw spend (not reduced by absorption)
        expect(foodMetric?.averageMonthly).toBe(570);
        expect(foodMetric?.currentMonth).toBe(580);

        // Total monthly spend is never double-counted: Oct=620, Nov=540 -> avg=580; Dec=590
        expect(summary.averageMonthlyTotal).toBe(580);
        expect(summary.currentMonthTotal).toBe(590);
    });
});
