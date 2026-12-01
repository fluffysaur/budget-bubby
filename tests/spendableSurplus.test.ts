/**
 * Spendable surplus: per-month caps from stored budget rows, tracked-month
 * eligibility, recurring deductions, and the month-end sweep detector (#358).
 */
import { describe, it, expect } from "vitest";
import {
    calculateCumulativeSurplus,
    calculateSpendableMonth,
    detectUnspentMonthEndSurplus,
    isMemberPerspective,
} from "../src/lib/financialFormulas";
import type {
    Category,
    Expense,
    MonthlyBudgetHistoryRow,
    RecurringItem,
} from "../src/types/finance";

const A = "mem-a";
const B = "mem-b";

const categories: Category[] = [
    {
        id: "cat-food",
        household_id: "hh-1",
        name: "Food",
        color: "#F59E0B",
        icon: "utensils",
        is_system: true,
        group: "spendable",
    },
    {
        id: "cat-buffer",
        household_id: "hh-1",
        name: "Buffer",
        color: "#64748B",
        icon: "shield",
        is_system: true,
        group: "spendable",
    },
    {
        id: "cat-inv",
        household_id: "hh-1",
        name: "Investments",
        color: "#10B981",
        icon: "trending-up",
        is_system: true,
        group: "allocation",
    },
];

/** A member's stored budget row: Food + Buffer spendable, Investments not. */
function row(
    month: string,
    owner: string,
    food: number,
    buffer = 0,
    inv = 500,
): MonthlyBudgetHistoryRow {
    const id = `mb-${owner}-${month}`;
    const cat = (category_id: string, allocated_amount: number) => ({
        id: `${id}-${category_id}`,
        monthly_budget_id: id,
        category_id,
        percentage: 0,
        allocated_amount,
    });
    return {
        budget: {
            id,
            household_id: "hh-1",
            owner_id: owner,
            month,
            gross_salary: 5000,
            bonus: 0,
            cpf_deduction: 1000,
            taxes_deduction: 0,
            insurance_deduction: 0,
            after_deductions: 4000,
            is_locked: true,
        },
        categories: [
            cat("cat-food", food),
            cat("cat-buffer", buffer),
            cat("cat-inv", inv),
        ],
    };
}

let seq = 0;
function exp(
    date: string,
    amount: number,
    over: Partial<Expense> = {},
): Expense {
    seq += 1;
    return {
        id: `e-${seq}`,
        household_id: "hh-1",
        payer_id: A,
        category_id: "cat-food",
        date,
        item: "Spend",
        amount,
        is_shared: false,
        split_ratio: 0.5,
        settled: false,
        ...over,
    };
}

function item(over: Partial<RecurringItem>): RecurringItem {
    return {
        id: over.id ?? `ri-${(seq += 1)}`,
        household_id: "hh-1",
        owner_id: A,
        type: "subscription",
        name: "Item",
        amount: 10,
        frequency: "monthly",
        payment_month: null,
        start_date: null,
        end_date: null,
        notes: null,
        monthly_amortized_amount: 10,
        due_day: 1,
        category_id: "cat-food",
        ...over,
    };
}

describe("calculateSpendableMonth", () => {
    it("caps from the month's own row, keeping Buffer and dropping allocations", () => {
        const result = calculateSpendableMonth("2026-08", {
            history: [row("2026-08", A, 800, 200), row("2026-09", A, 5000)],
            expenses: [exp("2026-08-03", 300)],
            categories,
        });
        expect(result.cap).toBe(1000);
        expect(result.spent).toBe(300);
        expect(result.delta).toBe(700);
        expect(result.hasBudget).toBe(true);
        expect(result.hasExpense).toBe(true);
    });

    it("deducts spendable and uncategorized recurring items active that month", () => {
        const recurringItems = [
            item({ id: "sub", amount: 20, monthly_amortized_amount: 20 }),
            item({
                id: "loose",
                amount: 15,
                monthly_amortized_amount: 15,
                category_id: null,
            }),
            item({
                id: "invest-plan",
                amount: 100,
                monthly_amortized_amount: 100,
                category_id: "cat-inv",
            }),
            item({
                id: "later",
                amount: 50,
                monthly_amortized_amount: 50,
                start_date: "2026-09-01",
            }),
            item({
                id: "mortgage",
                type: "bill",
                amount: 1200,
                monthly_amortized_amount: 1200,
                paid_from_cpf_oa: true,
            }),
        ];
        const aug = calculateSpendableMonth("2026-08", {
            history: [row("2026-08", A, 1000)],
            expenses: [exp("2026-08-03", 100)],
            categories,
            recurringItems,
        });
        expect(aug.recurringSpent).toBe(35);
        expect(aug.spent).toBe(135);
        expect(aug.delta).toBe(865);

        const sep = calculateSpendableMonth("2026-09", {
            history: [row("2026-09", A, 1000)],
            expenses: [],
            categories,
            recurringItems,
        });
        expect(sep.recurringSpent).toBe(85);
    });

    it("excludes goal-funded expenses from spent", () => {
        const result = calculateSpendableMonth("2026-08", {
            history: [row("2026-08", A, 1000)],
            expenses: [
                exp("2026-08-03", 200),
                exp("2026-08-04", 500, { goal_id: "goal-trip" }),
            ],
            categories,
        });
        expect(result.spent).toBe(200);
        expect(result.goalSpent).toBe(500);
    });

    it("Combined sums the members' rows that exist, counting joint recurring once", () => {
        const recurringItems = [
            item({
                id: "joint",
                owner_id: "joint",
                amount: 40,
                monthly_amortized_amount: 40,
            }),
            item({
                id: "b-only",
                owner_id: B,
                amount: 30,
                monthly_amortized_amount: 30,
            }),
        ];
        const both = calculateSpendableMonth("2026-08", {
            history: [row("2026-08", A, 600), row("2026-08", B, 400)],
            expenses: [exp("2026-08-03", 100)],
            categories,
            recurringItems,
        });
        expect(both.cap).toBe(1000);
        expect(both.recurringSpent).toBe(70);

        const onlyA = calculateSpendableMonth("2026-08", {
            history: [row("2026-08", A, 600)],
            expenses: [exp("2026-08-03", 100, { payer_id: B })],
            categories,
            recurringItems,
        });
        expect(onlyA.cap).toBe(600);
        // A's half of the joint item; B has no row so B's item isn't counted
        expect(onlyA.recurringSpent).toBe(20);
        // Household expenses all count in Combined view
        expect(onlyA.spent).toBe(120);
    });

    it("Personal view uses the member's row and attributed expenses only", () => {
        const history = [row("2026-08", A, 600), row("2026-08", B, 400)];
        const bOnly = calculateSpendableMonth("2026-08", {
            history,
            expenses: [exp("2026-08-03", 100, { payer_id: B })],
            categories,
            memberId: A,
            perspective: "personal",
        });
        expect(bOnly.cap).toBe(600);
        expect(bOnly.hasBudget).toBe(true);
        expect(bOnly.hasExpense).toBe(false);

        const shared = calculateSpendableMonth("2026-08", {
            history,
            expenses: [
                exp("2026-08-03", 100, { payer_id: B, is_shared: true }),
            ],
            categories,
            memberId: A,
            perspective: "personal",
        });
        expect(shared.hasExpense).toBe(true);
        expect(shared.spent).toBe(50);
    });

    it("scopes to the member when the perspective is their member id (as the app passes it)", () => {
        const history = [row("2026-08", A, 600), row("2026-08", B, 400)];
        const month = calculateSpendableMonth("2026-08", {
            history,
            expenses: [
                exp("2026-08-03", 610),
                exp("2026-08-04", 300, { payer_id: B }),
            ],
            categories,
            memberId: A,
            perspective: A,
        });
        // Partner's cap is not added while their spend is excluded
        expect(month.cap).toBe(600);
        expect(month.spent).toBe(610);
        expect(month.delta).toBe(-10);
    });
});

describe("isMemberPerspective", () => {
    it("is true for any non-household perspective with a member", () => {
        expect(isMemberPerspective(A, A)).toBe(true);
        expect(isMemberPerspective("personal", A)).toBe(true);
    });

    it("is false for the household view or without a member", () => {
        expect(isMemberPerspective("household", A)).toBe(false);
        expect(isMemberPerspective(A, undefined)).toBe(false);
        expect(isMemberPerspective(undefined, undefined)).toBe(false);
    });
});

describe("calculateCumulativeSurplus", () => {
    const history = [
        row("2026-06", A, 1000), // row but no expense: auto-created, untracked
        row("2026-07", A, 1000),
        // 2026-08: no row at all
        row("2026-09", A, 1200),
        row("2026-10", A, 1000), // current month
        row("2026-11", A, 1000), // future
    ];
    const expenses = [
        exp("2026-07-05", 900),
        exp("2026-08-05", 300),
        exp("2026-09-05", 1300),
        exp("2026-10-02", 250),
        exp("2026-11-02", 50),
    ];

    it("banks completed tracked months only, using each month's own cap", () => {
        const result = calculateCumulativeSurplus({
            months: [
                "2026-06",
                "2026-07",
                "2026-08",
                "2026-09",
                "2026-10",
                "2026-11",
            ],
            currentMonth: "2026-10",
            history,
            expenses,
            categories,
        });

        expect(result.monthlyHistory.map((p) => p.month)).toEqual([
            "2026-07",
            "2026-09",
        ]);
        expect(result.monthlyHistory.map((p) => p.delta)).toEqual([100, -100]);
        expect(result.monthlyHistory.map((p) => p.cumulative)).toEqual([
            100, 0,
        ]);
        expect(result.cumulativeSurplus).toBe(0);

        expect(result.inProgress?.month).toBe("2026-10");
        expect(result.inProgress?.delta).toBe(750);
        // In-progress month is never banked
        expect(result.inProgress?.cumulative).toBe(0);
    });

    it("shows the current month once it has a row, even before any expense", () => {
        const result = calculateCumulativeSurplus({
            months: ["2026-09", "2026-10"],
            currentMonth: "2026-10",
            history,
            expenses: [exp("2026-09-05", 1000)],
            categories,
        });
        expect(result.inProgress?.delta).toBe(1000);
        expect(result.cumulativeSurplus).toBe(200);
    });

    it("has no in-progress month without a row, and nothing banked when untracked", () => {
        const result = calculateCumulativeSurplus({
            months: ["2026-05", "2026-06"],
            currentMonth: "2026-06",
            history: [row("2026-05", A, 1000)],
            expenses: [],
            categories,
        });
        expect(result.monthlyHistory).toEqual([]);
        expect(result.cumulativeSurplus).toBe(0);
        expect(result.inProgress).toBeNull();
    });

    it("includes a selected past month as completed when the window ends there", () => {
        const result = calculateCumulativeSurplus({
            months: ["2026-07", "2026-08", "2026-09"],
            currentMonth: "2026-10",
            history,
            expenses,
            categories,
        });
        expect(result.monthlyHistory.map((p) => p.month)).toEqual([
            "2026-07",
            "2026-09",
        ]);
        expect(result.inProgress).toBeNull();
    });
});

describe("detectUnspentMonthEndSurplus", () => {
    it("detects last month's unspent spendable surplus after recurring items", () => {
        const result = detectUnspentMonthEndSurplus({
            currentMonth: "2026-10",
            history: [row("2026-09", A, 1200)],
            expenses: [exp("2026-09-10", 800)],
            categories,
            recurringItems: [
                item({ amount: 50, monthly_amortized_amount: 50 }),
                item({
                    amount: 25,
                    monthly_amortized_amount: 25,
                    category_id: null,
                }),
            ],
        });
        expect(result).toEqual({
            hasUnspentSurplus: true,
            surplusAmount: 325,
            lastMonth: "2026-09",
        });
    });

    it("returns nothing when last month was overspent", () => {
        const result = detectUnspentMonthEndSurplus({
            currentMonth: "2026-10",
            history: [row("2026-09", A, 1200)],
            expenses: [exp("2026-09-10", 1300)],
            categories,
        });
        expect(result.hasUnspentSurplus).toBe(false);
        expect(result.surplusAmount).toBe(0);
    });

    it("returns nothing for an untracked month (no row, or no expense)", () => {
        const noRow = detectUnspentMonthEndSurplus({
            currentMonth: "2026-10",
            history: [],
            expenses: [exp("2026-09-10", 100)],
            categories,
        });
        expect(noRow.hasUnspentSurplus).toBe(false);

        const noExpense = detectUnspentMonthEndSurplus({
            currentMonth: "2026-10",
            history: [row("2026-09", A, 1200)],
            expenses: [],
            categories,
        });
        expect(noExpense.hasUnspentSurplus).toBe(false);
    });

    it("returns nothing while queries are loading", () => {
        const result = detectUnspentMonthEndSurplus({
            currentMonth: "2026-10",
            history: [row("2026-09", A, 1200)],
            expenses: [exp("2026-09-10", 100)],
            categories,
            queriesReady: false,
        });
        expect(result.hasUnspentSurplus).toBe(false);
    });
});
