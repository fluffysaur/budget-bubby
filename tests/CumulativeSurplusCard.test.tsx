/**
 * Surplus card + month-end sweep hook (#358): live TanStack Query data,
 * per-month caps from read-only budget history, tracked months only, and an
 * empty state before any completed tracked month.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { CumulativeSurplusCard } from "../src/components/budget/CumulativeSurplusCard";
import { useBudgetDetailQuery } from "../src/hooks/finance/budget";
import { useMonthEndSurplus } from "../src/hooks/useMonthEndSurplus";
import { mockFinanceService } from "../src/services/mockFinanceService";
import type {
    Category,
    CumulativeSurplusSummary,
    Expense,
    MonthlyBudgetHistoryRow,
} from "../src/types/finance";
import { withText } from "./helpers/textContent";

vi.mock("../src/context/HouseholdContext", () => ({
    useOptionalHousehold: () => ({ members: [{ id: "mem-a" }] }),
}));

// 2026-10-15 12:00 in Singapore
const MID_OCT = new Date("2026-10-15T04:00:00.000Z");

const food: Category = {
    id: "cat-food",
    household_id: "hh-1",
    name: "Food",
    color: "#F59E0B",
    icon: "utensils",
    is_system: true,
    group: "spendable",
};

function row(month: string, cap: number): MonthlyBudgetHistoryRow {
    return {
        budget: {
            id: `mb-${month}`,
            household_id: "hh-1",
            owner_id: "mem-a",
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
            {
                id: `mbc-${month}`,
                monthly_budget_id: `mb-${month}`,
                category_id: "cat-food",
                percentage: 0,
                allocated_amount: cap,
            },
        ],
    };
}

function exp(date: string, amount: number): Expense {
    return {
        id: `e-${date}-${amount}`,
        household_id: "hh-1",
        payer_id: "mem-a",
        category_id: "cat-food",
        date,
        item: "Spend",
        amount,
        is_shared: false,
        split_ratio: 0.5,
        settled: false,
    };
}

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
}

function stubService(history: MonthlyBudgetHistoryRow[], expenses: Expense[]) {
    vi.spyOn(mockFinanceService, "getCategories").mockResolvedValue([food]);
    vi.spyOn(mockFinanceService, "getRecurringItems").mockResolvedValue([]);
    vi.spyOn(mockFinanceService, "getExpenses").mockResolvedValue(expenses);
    vi.spyOn(mockFinanceService, "getMonthlyBudgetHistory").mockImplementation(
        async (months) =>
            history.filter((r) => months.includes(r.budget.month)),
    );
    return vi.spyOn(mockFinanceService, "getMonthlyBudget");
}

beforeEach(() => {
    mockFinanceService.resetData();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MID_OCT);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("CumulativeSurplusCard (live data)", () => {
    it("banks completed tracked months with their own caps and shows this month as Left", async () => {
        const getMonthlyBudget = stubService(
            [
                row("2026-07", 1000),
                row("2026-08", 1000),
                row("2026-09", 1500),
                row("2026-10", 800),
            ],
            [
                // 2026-07 has a row but no expense: skipped
                exp("2026-08-05", 900),
                exp("2026-09-05", 1000),
                exp("2026-10-02", 300),
            ],
        );

        render(<CumulativeSurplusCard selectedMonth="2026-10" />, { wrapper });

        expect(await screen.findByText("Oct Left")).toBeInTheDocument();
        const left = screen.getByTestId("current-month-surplus-badge");
        expect(left).toHaveTextContent(/\+S\$500\.00/);

        // Aug +100, Sep +500 (Sep's own 1500 cap); July and October excluded
        const banked = screen.getByTestId("total-banked-surplus-badge");
        expect(banked).toHaveTextContent(/\+S\$600\.00/);
        expect(screen.queryByText("Jul 2026")).not.toBeInTheDocument();
        expect(screen.getByText("Aug 2026")).toBeInTheDocument();
        expect(screen.getByText(/^Sept? 2026$/)).toBeInTheDocument();

        // Read-only: never builds (or auto-creates) a monthly budget
        expect(getMonthlyBudget).not.toHaveBeenCalled();
    });

    it("shows the empty state before any completed tracked month", async () => {
        stubService([row("2026-10", 800)], []);
        const onQuickAdd = vi.fn();
        window.addEventListener("openQuickAdd", onQuickAdd);

        render(<CumulativeSurplusCard selectedMonth="2026-10" />, { wrapper });

        expect(await screen.findByText("No History")).toBeInTheDocument();
        expect(screen.getByText("Oct Left")).toBeInTheDocument();
        expect(
            screen.queryByTestId("total-banked-surplus-badge"),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /log spend/i }));
        expect(onQuickAdd).toHaveBeenCalledTimes(1);
        window.removeEventListener("openQuickAdd", onQuickAdd);
    });
});

describe("CumulativeSurplusCard alongside the Budget page's month load", () => {
    /** Loads the month like BudgetPage does, which creates its row if missing. */
    function BudgetMonthLoader({ month }: { month: string }) {
        useBudgetDetailQuery(month, "personal", "mem-a", ["mem-a"]);
        return null;
    }

    it("picks up the current month's row created after the history read", async () => {
        let rows = [row("2026-09", 1000)];
        vi.spyOn(mockFinanceService, "getCategories").mockResolvedValue([food]);
        vi.spyOn(mockFinanceService, "getRecurringItems").mockResolvedValue([]);
        vi.spyOn(mockFinanceService, "getExpenses").mockResolvedValue([
            exp("2026-09-05", 600),
        ]);
        vi.spyOn(
            mockFinanceService,
            "getMonthlyBudgetHistory",
        ).mockImplementation(async (months) =>
            rows.filter((r) => months.includes(r.budget.month)),
        );
        // The insert lands after the history read has already returned
        vi.spyOn(mockFinanceService, "getMonthlyBudget").mockImplementation(
            async (month) => {
                await new Promise((resolve) => setTimeout(resolve, 20));
                const created = row(month, 800);
                rows = [...rows, created];
                return {
                    budget: created.budget,
                    categories: [],
                    disposablePool: 0,
                    totalSpent: 0,
                    totalRemaining: 0,
                };
            },
        );

        render(
            <>
                <BudgetMonthLoader month="2026-10" />
                <CumulativeSurplusCard selectedMonth="2026-10" />
            </>,
            { wrapper },
        );

        expect(await screen.findByText("Oct Left")).toBeInTheDocument();
    });
});

describe("CumulativeSurplusCard (precomputed summary)", () => {
    it("shows the in-progress month as Left, not Result", () => {
        const point = {
            month: "2026-10",
            cap: 1000,
            spent: 250,
            recurringSpent: 50,
            goalSpent: 0,
            delta: 750,
            cumulative: 0,
        };
        const summary: CumulativeSurplusSummary = {
            cumulativeSurplus: 0,
            monthlyHistory: [],
            inProgress: point,
        };
        render(
            <CumulativeSurplusCard selectedMonth="2026-10" summary={summary} />,
        );
        expect(screen.getByText("Oct Left")).toBeInTheDocument();
        expect(
            screen.getAllByText(withText(/\+S\$750\.00/)).length,
        ).toBeGreaterThanOrEqual(1);
        expect(screen.queryByText(/Result/)).not.toBeInTheDocument();
    });
});

describe("useMonthEndSurplus", () => {
    it("reads last month read-only and flags unspent surplus", async () => {
        const getMonthlyBudget = stubService(
            [row("2026-09", 1000)],
            [exp("2026-09-05", 600)],
        );
        const history = vi.mocked(mockFinanceService.getMonthlyBudgetHistory);

        const { result } = renderHook(() => useMonthEndSurplus("2026-10"), {
            wrapper,
        });

        await waitFor(() => expect(result.current.settled).toBe(true));
        expect(result.current.pending).toBe(true);
        expect(history).toHaveBeenCalledWith(["2026-09"]);
        expect(getMonthlyBudget).not.toHaveBeenCalled();
    });

    it("does not flag a sweep when last month was never tracked", async () => {
        stubService([], [exp("2026-09-05", 600)]);

        const { result } = renderHook(() => useMonthEndSurplus("2026-10"), {
            wrapper,
        });

        await waitFor(() => expect(result.current.settled).toBe(true));
        expect(result.current.pending).toBe(false);
    });
});
