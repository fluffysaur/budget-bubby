import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ExpenseListTable } from "../src/components/expenses/ExpenseListTable";
import {
    aggregateSpendTags,
    splitSpendByCategory,
} from "../src/lib/spendTags";
import { recapExpensesFor, spendBetween } from "../src/lib/bubby/recap";
import { checkPartnerSharedSpendReminders } from "../src/lib/reminders/rules";
import type {
    Category,
    Expense,
    HouseholdMember,
    Perspective,
} from "../src/types/finance";

const ME = "m1";
const PARTNER = "m2";
const categories = [
    { id: "food", name: "Food", color: "#111111" },
    { id: "fun", name: "Fun", color: "#222222" },
] as Category[];
const members = [
    { id: ME, household_id: "hh", display_name: "Alex", role: "owner" },
    { id: PARTNER, household_id: "hh", display_name: "Sam", role: "member" },
] as HouseholdMember[];

function exp(id: string, extra: Partial<Expense>): Expense {
    return {
        id,
        household_id: "hh",
        payer_id: ME,
        category_id: "food",
        date: "2026-10-27",
        item: id,
        amount: 10,
        is_shared: false,
        split_ratio: 0,
        settled: false,
        tags: ["Trip"],
        ...extra,
    };
}

// split_ratio is the non-payer's part: I owe 30 of Sam's 100, and 60 of my 80
const expenses = [
    exp("Dinner", {
        amount: 100,
        payer_id: PARTNER,
        is_shared: true,
        split_ratio: 0.3,
        partner_category_id: "fun",
    }),
    exp("Groceries", { amount: 80, is_shared: true, split_ratio: 0.25 }),
    exp("Coffee", { amount: 10 }),
];

function renderLedger(perspective: Perspective, tags?: string[]) {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ExpenseListTable
                expenses={expenses}
                categories={categories}
                members={members}
                perspective={perspective}
                activeMemberId={ME}
                filter={{ tags }}
            />
        </QueryClientProvider>,
    );
}

describe("shared spend in a personal view", () => {
    it("adds up tags by the member's share and category", () => {
        const [mine] = aggregateSpendTags(expenses, categories, ME);
        expect(mine.totalAmount).toBe(100);
        expect(mine.categories.map((c) => [c.name, c.amount])).toEqual([
            ["Food", 70],
            ["Fun", 30],
        ]);
        expect(aggregateSpendTags(expenses, categories)[0].totalAmount).toBe(
            190,
        );
    });

    it("splits categories by the member's share", () => {
        const amounts = (memberId?: string) =>
            splitSpendByCategory(expenses, categories, memberId).map((s) => [
                s.name,
                s.amount,
            ]);
        expect(amounts(ME)).toEqual([
            ["Food", 70],
            ["Fun", 30],
        ]);
        expect(amounts()).toEqual([["Food", 190]]);
    });

    it("recaps the member's share, and leaves out the partner's own spends", () => {
        const all = [...expenses, exp("Shoes", { payer_id: PARTNER })];
        const spent = (memberId?: string) =>
            spendBetween(
                recapExpensesFor(all, memberId),
                "2026-10-26",
                "2026-11-01",
            );
        expect(spent(ME)).toBe(100);
        expect(spent()).toBe(200);
    });

    it("tells the partner their own share of an uneven split", () => {
        const [reminder] = checkPartnerSharedSpendReminders(
            expenses,
            members,
            ME,
            "2026-10-28",
        );
        expect(reminder.message).toBe("Your share: S$30.00");
    });

    it("shows the share with the full price in rows, and adds up the day", () => {
        renderLedger(ME);
        const dinner = screen
            .getAllByTestId("expense-row")
            .find((row) => within(row).queryByText("Dinner"))!;
        expect(dinner).toHaveTextContent("S$30.00of S$100.00");
        expect(screen.getAllByTestId("expense-full-amount")).toHaveLength(2);
        expect(screen.getByText("S$100.00", { selector: ".font-semibold" }))
            .toBeInTheDocument();
    });

    it("keeps full amounts in the household view", () => {
        renderLedger("household");
        expect(screen.queryByTestId("expense-full-amount")).toBeNull();
        expect(screen.getByText("S$190.00")).toBeInTheDocument();
    });

    it("heads a tag-filtered ledger with the member's share", () => {
        renderLedger(ME, ["Trip"]);
        expect(screen.getByTestId("active-tag-summary")).toHaveTextContent(
            "S$100.00",
        );
    });
});
