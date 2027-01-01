import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { RecentTransactionsCard } from "../RecentTransactionsCard";
import type { Expense } from "../../../types/finance";

let perspective: "household" | "personal" = "household";
let activeMember: { id: string } | null = { id: "m1" };
let queryState: { data?: Expense[]; isPending: boolean };
const useExpensesQuery = vi.fn();
const invalidateExpenses = vi.fn();

vi.mock("../../../context/HouseholdContext", () => ({
    useHousehold: () => ({
        perspective,
        activeMember,
    }),
}));
vi.mock("../../../hooks/finance/expenses", () => ({
    useExpensesQuery: (f: unknown) => {
        useExpensesQuery(f);
        return queryState;
    },
}));
vi.mock("../../../hooks/finance/categories", () => ({
    useCategoriesQuery: () => ({
        data: [
            { id: "c1", name: "Food", color: "#aaaaaa", icon: "" },
            { id: "c2", name: "Fun", color: "#bbbbbb", icon: "" },
        ],
    }),
}));
vi.mock("../../../hooks/finance/shared", () => ({
    useInvalidateFinance: () => ({ invalidateExpenses }),
}));
vi.mock("../../../hooks/useCurrentMonth", () => ({
    useCurrentMonth: () => "2026-11",
}));
vi.mock("../../expenses/ExpenseFormModal", () => ({
    ExpenseFormModal: ({
        expense,
        onExpenseUpdated,
    }: {
        expense: Expense;
        onExpenseUpdated: () => void;
    }) => (
        <div data-testid="edit-modal">
            {expense.item}
            <button type="button" onClick={onExpenseUpdated}>
                Save
            </button>
        </div>
    ),
}));
vi.mock("../../ui/CurrencyText", () => ({
    CurrencyText: ({ amount }: { amount: number }) => <span>{amount}</span>,
}));

function exp(i: number, payer = "m1", isShared = false): Expense {
    return {
        id: `e${i}`,
        item: `Item ${i}`,
        amount: i,
        date: `2026-11-${String(i).padStart(2, "0")}`,
        category_id: "c1",
        payer_id: payer,
        is_shared: isShared,
    } as Expense;
}

describe("RecentTransactionsCard", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-20T04:00:00Z"));
        perspective = "household";
        activeMember = { id: "m1" };
        useExpensesQuery.mockClear();
        invalidateExpenses.mockClear();
        queryState = { data: [], isPending: false };
    });

    it("shows the latest five, newest first", () => {
        queryState = {
            data: [1, 2, 3, 4, 5, 6, 7].map((i) => exp(i)),
            isPending: false,
        };
        render(<RecentTransactionsCard />);
        const rows = screen.getAllByRole("button", { name: /^Edit / });
        expect(rows).toHaveLength(5);
        expect(rows[0]).toHaveAccessibleName(/^Edit Item 7/);
        expect(rows[4]).toHaveAccessibleName(/^Edit Item 3/);
    });

    it("queries the whole household in the combined view", () => {
        render(<RecentTransactionsCard />);
        expect(useExpensesQuery).toHaveBeenCalledWith({
            month: "2026-11",
        });
    });

    it("shows your share of a shared expense, with the full price", () => {
        perspective = "personal";
        queryState = {
            data: [
                {
                    ...exp(8, "m2", true),
                    split_ratio: 0.25,
                    partner_category_id: "c2",
                },
            ],
            isPending: false,
        };
        render(<RecentTransactionsCard />);
        const row = screen.getByRole("button", { name: /^Edit Item 8/ });
        expect(row).toHaveTextContent(/2of 8$/);
        expect(row).toHaveTextContent("Fun");
    });

    it("includes own and partner-paid shared expenses in personal view, excluding partner personal expenses", () => {
        perspective = "personal";
        queryState = {
            data: [
                exp(1, "m1", false),
                exp(2, "m2", false),
                exp(3, "m2", true),
            ],
            isPending: false,
        };
        render(<RecentTransactionsCard />);
        expect(useExpensesQuery).toHaveBeenCalledWith({
            month: "2026-11",
        });
        const rows = screen.getAllByRole("button", { name: /^Edit / });
        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveAccessibleName(/^Edit Item 3/);
        expect(rows[1]).toHaveAccessibleName(/^Edit Item 1/);
    });

    it("shows an empty state that opens quick add", () => {
        const opened = vi.fn();
        window.addEventListener("openQuickAdd", opened);
        render(<RecentTransactionsCard />);
        expect(screen.getByText("No Spends")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Log Spend" }));
        expect(opened).toHaveBeenCalledTimes(1);
        window.removeEventListener("openQuickAdd", opened);
    });

    it("shows a skeleton while loading", () => {
        queryState = { data: undefined, isPending: true };
        render(<RecentTransactionsCard />);
        expect(screen.getByTestId("recent-skeleton")).toBeInTheDocument();
    });

    it("opens the edit modal from a row", () => {
        queryState = { data: [exp(2)], isPending: false };
        render(<RecentTransactionsCard />);
        fireEvent.click(screen.getByRole("button", { name: /^Edit Item 2/ }));
        expect(screen.getByTestId("edit-modal")).toHaveTextContent("Item 2");
    });

    it("opens the edit modal when a long item name is tapped", () => {
        const long = "A very long merchant name that would be truncated here";
        queryState = {
            data: [{ ...exp(2), item: long }],
            isPending: false,
        };
        render(<RecentTransactionsCard />);
        fireEvent.click(screen.getByText(long));
        expect(screen.getByTestId("edit-modal")).toHaveTextContent(long);
    });

    it("excludes future-dated expenses", () => {
        queryState = {
            data: [exp(5), exp(25)],
            isPending: false,
        };
        render(<RecentTransactionsCard />);
        expect(screen.getByText("Item 5")).toBeInTheDocument();
        expect(screen.queryByText("Item 25")).toBeNull();
    });

    it("shows the skeleton until the member resolves in personal view", () => {
        perspective = "personal";
        activeMember = null;
        queryState = { data: [exp(1, "m2")], isPending: false };
        render(<RecentTransactionsCard />);
        expect(screen.getByTestId("recent-skeleton")).toBeInTheDocument();
        expect(screen.queryByText("Item 1")).toBeNull();
    });

    it("refreshes expenses after saving an edit", () => {
        queryState = { data: [exp(2)], isPending: false };
        render(<RecentTransactionsCard />);
        fireEvent.click(screen.getByRole("button", { name: /^Edit Item 2/ }));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(invalidateExpenses).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("edit-modal")).toBeNull();
    });

    it("links View All to the ledger", () => {
        const onSeeAll = vi.fn();
        queryState = { data: [exp(1)], isPending: false };
        render(<RecentTransactionsCard onSeeAll={onSeeAll} />);
        fireEvent.click(screen.getByRole("button", { name: /View All/i }));
        expect(onSeeAll).toHaveBeenCalledTimes(1);
    });

    it("shows a sticker, the category and a short date", () => {
        queryState = { data: [exp(7)], isPending: false };
        render(<RecentTransactionsCard />);
        const row = screen.getByRole("button", { name: /^Edit Item 7/ });
        expect(row).toHaveTextContent("Food, 7 Nov");
        expect(row).not.toHaveTextContent("2026");
        expect(
            screen.getByTestId("recent-tile").querySelector("[data-sticker]"),
        ).not.toBeNull();
    });
});
