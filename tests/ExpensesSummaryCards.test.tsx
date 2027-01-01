import {
    render,
    screen,
    waitFor,
    fireEvent,
    within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { closeSheet, openFilters, openSheet } from "./helpers/sheet";
import { ExpensesPage } from "../src/pages/ExpensesPage";
import * as HouseholdModule from "../src/context/HouseholdContext";
import { queryClient } from "../src/lib/queryClient";
import { financeService } from "../src/services/financeService";
import { matchesExpenseFilter } from "../src/hooks/finance/expenses";
import { getCurrentMonth } from "../src/lib/dateUtils";
import type { Expense } from "../src/types/finance";

/** Waits for the summary line, e.g. "S$140.00 spent". */
const findSummary = (re: RegExp) =>
    waitFor(() => {
        const line = screen.getByTestId("expenses-summary");
        expect(line).toHaveTextContent(re);
        return line;
    });

const { HouseholdProvider } = HouseholdModule;
const memberLimit = vi.hoisted(() => ({ value: 0 }));

vi.mock("../src/context/HouseholdContext", async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import("../src/context/HouseholdContext")
        >();
    return {
        ...actual,
        useHousehold: () => {
            const real = actual.useHousehold();
            return memberLimit.value > 0
                ? { ...real, members: real.members.slice(0, memberLimit.value) }
                : real;
        },
    };
});

function make(
    id: string,
    item: string,
    amount: number,
    is_shared: boolean,
    category_id: string,
): Expense {
    return {
        id,
        household_id: "hh-00000000-0001",
        payer_id: "mem-00000000-0011",
        category_id,
        date: `${getCurrentMonth()}-02`,
        item,
        amount,
        is_shared,
        split_ratio: 0,
        settled: false,
        tags: [],
    } as Expense;
}

const all = [
    make("a", "Alpha Lunch", 100, false, "cat-00000000-0101"),
    make("b", "Beta Dinner", 40, true, "cat-00000000-0101"),
];

const SHARED_ROW = /Shared this month\s*S\$40(\.00)?/;

function renderPage() {
    return render(
        <HouseholdProvider>
            <ExpensesPage />
        </HouseholdProvider>,
    );
}

describe("Expenses summary line and sheets", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        memberLimit.value = 0;
        localStorage.clear();
        queryClient.clear();
        queryClient.setDefaultOptions({ queries: { retry: false } });
        vi.spyOn(financeService, "getExpenses").mockImplementation((filter) =>
            Promise.resolve(all.filter((e) => matchesExpenseFilter(e, filter))),
        );
    });
    afterEach(() => vi.restoreAllMocks());

    it("shows what was spent, with no goal line when no goal paid", async () => {
        renderPage();
        await findSummary(/^S\$140(\.00)? spent$/);
        expect(screen.queryByTestId("goal-spend-line")).not.toBeInTheDocument();
        expect(screen.queryByText(/^Left to Spend$/)).not.toBeInTheDocument();
        expect(screen.queryByText(/^Unsettled$/)).not.toBeInTheDocument();
    });

    it("opens Trends with what's left, the budget and the daily pace", async () => {
        renderPage();
        await findSummary(/spent/);
        const sheet = await openSheet("Trends", "Trends");
        expect(
            await within(sheet).findByText("Left to Spend"),
        ).toBeInTheDocument();
        expect(within(sheet).getByText("Budget")).toBeInTheDocument();
        expect(within(sheet).getByText("Left per day")).toBeInTheDocument();
        expect(
            within(sheet).getByTestId("expense-trends-card"),
        ).toBeInTheDocument();
    });

    it("opens Settle with the amount owed, the shared total and Settle Up", async () => {
        renderPage();
        await findSummary(/spent/);
        const button = await screen.findByRole("button", {
            name: "Settle, money owed",
        });
        // A dot, not the amount: that leads the sheet
        expect(button).not.toHaveTextContent("S$");
        expect(within(button).getByTestId("action-dot")).toBeInTheDocument();
        fireEvent.click(button);
        const sheet = await screen.findByRole("dialog", { name: "Settle" });
        expect(sheet).toHaveTextContent(SHARED_ROW);
        expect(
            within(sheet).getByRole("button", { name: "Settle Up" }),
        ).toBeInTheDocument();
    });

    it("hides Settle with fewer than 2 members and no history", async () => {
        memberLimit.value = 1;
        renderPage();
        await findSummary(/spent$/);
        expect(
            screen.queryByRole("button", { name: /^Settle/ }),
        ).not.toBeInTheDocument();
    });

    it("keeps past settle-ups reachable with fewer than 2 members", async () => {
        memberLimit.value = 1;
        vi.spyOn(financeService, "getSettleUps").mockResolvedValue({
            settleUps: [
                {
                    id: "su-1",
                    household_id: "hh-00000000-0001",
                    payer_id: "mem-00000000-0011",
                    payee_id: "mem-00000000-0012",
                    amount: 25,
                    settled_on: `${getCurrentMonth()}-01`,
                    expense_ids: ["a"],
                },
            ],
        } as Awaited<ReturnType<typeof financeService.getSettleUps>>);
        renderPage();
        const sheet = await openSheet("Settle", "Settle");
        expect(within(sheet).getByText("History")).toBeInTheDocument();
        expect(within(sheet).getByText("S$25.00")).toBeInTheDocument();
        expect(
            within(sheet).queryByRole("button", { name: "Settle Up" }),
        ).not.toBeInTheDocument();
    });

    it("leaves set-aside entries out of the spent line but in the list", async () => {
        vi.mocked(financeService.getExpenses).mockImplementation((filter) =>
            Promise.resolve(
                [
                    ...all,
                    make("c", "December ETF", 500, false, "cat-00000000-0104"),
                    make("d", "Emergency Pot", 300, false, "cat-00000000-0105"),
                ].filter((e) => matchesExpenseFilter(e, filter)),
            ),
        );
        renderPage();
        await findSummary(/^S\$140(\.00)? spent$/);
        expect(await screen.findByText("December ETF")).toBeInTheDocument();
        expect(screen.getByText("Emergency Pot")).toBeInTheDocument();
    });

    it("adds goal spend under the spent line and breaks it down in a sheet", async () => {
        const goals = await financeService.getGoals();
        vi.mocked(financeService.getExpenses).mockImplementation((filter) =>
            Promise.resolve(
                [
                    ...all,
                    {
                        ...make("g", "Cabinet Deposit", 5000, false, ""),
                        category_id: null,
                        goal_id: goals[0].id,
                    },
                ].filter((e) => matchesExpenseFilter(e, filter)),
            ),
        );
        renderPage();
        await findSummary(/^S\$140(\.00)? spent$/);
        expect(await screen.findByText("Cabinet Deposit")).toBeInTheDocument();
        const line = screen.getByTestId("goal-spend-line");
        expect(line).toHaveTextContent("+ S$5,000.00 from goals");

        fireEvent.click(line);
        const sheet = await screen.findByRole("dialog", { name: "Spent" });
        await within(sheet).findByText(goals[0].title);
        expect(within(sheet).getByText("S$140.00")).toBeInTheDocument();
        expect(within(sheet).getByText("S$5,000.00")).toBeInTheDocument();
        expect(within(sheet).getByText("S$5,140.00")).toBeInTheDocument();
    });

    it("keeps whole-month stats while a search narrows the list", async () => {
        renderPage();
        await findSummary(/spent$/);
        await screen.findByText("Beta Dinner");

        openFilters();
        fireEvent.change(
            screen.getByPlaceholderText("Search merchant, item, note..."),
            { target: { value: "Alpha" } },
        );

        await waitFor(() =>
            expect(screen.queryByText("Beta Dinner")).not.toBeInTheDocument(),
        );
        expect(screen.getByText("Alpha Lunch")).toBeInTheDocument();
        await findSummary(/^S\$140(\.00)? spent$/);
        await closeSheet("Filter");
        const sheet = await openSheet(/^Settle/, "Settle");
        expect(sheet).toHaveTextContent(SHARED_ROW);
        const calls = vi.mocked(financeService.getExpenses).mock.calls;
        expect(
            calls.every(([f]) => f === undefined || (f.month && !f.search)),
        ).toBe(true);
    });
});
