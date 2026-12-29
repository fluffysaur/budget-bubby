/**
 * Set-aside checklist:
 * - which items show, their progress and order
 * - what tapping an open item prefills, and on which date
 * - the section's badge, tiles and empty state
 */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SetAsideSection } from "../src/components/budget/SetAsideSection";
import { PrivacyProvider } from "../src/context/PrivacyContext";
import { expensesPath, parseExpensesLink } from "../src/lib/sectionPaths";
import {
    buildSetAsidePrefill,
    getSetAsideDate,
    getSetAsideItems,
} from "../src/lib/setAside";
import type { MonthlyBudgetCategoryDetail } from "../src/types/finance";

function line(
    name: string,
    allocated: number,
    spent = 0,
    group: "spendable" | "allocation" = "allocation",
): MonthlyBudgetCategoryDetail {
    return {
        id: `mbc-${name}`,
        monthly_budget_id: "mb-1",
        category_id: `cat-${name}`,
        percentage: 0,
        allocated_amount: allocated,
        actualSpent: spent,
        remaining: allocated - spent,
        category: {
            id: `cat-${name}`,
            household_id: "hh-1",
            name,
            color: "#10B981",
            icon: "heart",
            is_system: false,
            group,
        },
    };
}

describe("getSetAsideItems", () => {
    it("tracks part done and done from the logged share", () => {
        const [part, done] = getSetAsideItems([
            line("Tithing", 300, 300),
            line("Investments", 500, 120.5),
        ]);
        expect(part).toMatchObject({
            name: "Investments",
            saved: 120.5,
            remaining: 379.5,
            isDone: false,
        });
        expect(done).toMatchObject({
            name: "Tithing",
            remaining: 0,
            isDone: true,
        });
    });

    it("includes Savings; leaves out $0 and Spend categories", () => {
        const items = getSetAsideItems([
            line("Food", 400, 0, "spendable"),
            line("Investments", 0),
            line("Savings", 600),
        ]);
        expect(items.map((i) => i.name)).toEqual(["Savings"]);
    });

    it("keeps budget order, with done items at the end", () => {
        const items = getSetAsideItems([
            line("A", 10, 10),
            line("B", 10),
            line("C", 10, 12),
            line("D", 10, 5),
        ]);
        expect(items.map((i) => i.name)).toEqual(["B", "D", "A", "C"]);
    });

    it("ignores float noise when deciding an item is done", () => {
        const [item] = getSetAsideItems([line("Savings", 0.3, 0.1 + 0.2)]);
        expect(item.isDone).toBe(true);
        expect(
            getSetAsideItems([line("Savings", 300, 299.99)])[0],
        ).toMatchObject({ isDone: false, remaining: 0.01 });
    });
});

describe("prefill", () => {
    it.each([
        ["the current month", "2026-12", "2026-12-15"],
        ["a past month", "2026-11", "2026-11-30"],
        ["a leap February", "2024-02", "2024-02-29"],
        ["last December", "2025-12", "2025-12-31"],
        ["a future month", "2027-01", "2027-01-01"],
    ])("dates an entry for %s", (_, month, expected) => {
        expect(getSetAsideDate(month, "2026-12-15")).toBe(expected);
    });

    it("asks for what remains, paid by the owner and not shared", () => {
        const [item] = getSetAsideItems([line("Investments", 500, 120.5)]);
        expect(
            buildSetAsidePrefill(item, "mem-b", "2026-11", "2026-12-15"),
        ).toEqual({
            item: "Investments",
            amount: 379.5,
            category_id: "cat-Investments",
            payer_id: "mem-b",
            is_shared: false,
            date: "2026-11-30",
        });
    });
});

describe("expenses link", () => {
    it("round-trips a category and month", () => {
        const link = { categoryId: "cat-1", month: "2026-11" };
        const url = new URL(expensesPath(link), "https://app.test");
        expect(parseExpensesLink(url.pathname, url.search)).toEqual(link);
    });

    it("ignores other pages and malformed months", () => {
        const search = "?category=cat-1&month=2026-11";
        expect(parseExpensesLink("/spend/budget", search)).toBeNull();
        expect(parseExpensesLink("/spend/expenses", "")).toBeNull();
        expect(
            parseExpensesLink("/spend/expenses", "?category=c&month=2026-13"),
        ).toBeNull();
    });
});

describe("SetAsideSection", () => {
    const renderSection = (
        lines: MonthlyBudgetCategoryDetail[],
        props = {},
    ) => {
        const onSelect = vi.fn();
        const onAdd = vi.fn();
        render(
            <PrivacyProvider>
                <SetAsideSection
                    items={getSetAsideItems(lines)}
                    ownerName="Alex"
                    onSelect={onSelect}
                    onAdd={onAdd}
                    {...props}
                />
            </PrivacyProvider>,
        );
        return { onSelect, onAdd };
    };

    it("shows each tile's progress and counts what is done", () => {
        const { onSelect } = renderSection([
            line("Savings", 600),
            line("Investments", 500, 125),
            line("Tithing", 300, 300),
        ]);
        expect(screen.getByText("1 of 3")).toBeInTheDocument();

        const open = screen.getByRole("button", {
            name: "Alex, Investments, S$125 of S$500 set aside",
        });
        expect(within(open).getByTestId("set-aside-jar-fill")).toHaveStyle({
            transform: "scaleY(0.25)",
        });

        const done = screen.getByRole("button", {
            name: "Alex, Tithing, done, S$300 set aside",
        });
        expect(done).toHaveTextContent("S$300");
        expect(done).not.toHaveTextContent("of S$300");

        fireEvent.click(open);
        expect(onSelect).toHaveBeenCalledWith(
            expect.objectContaining({ categoryId: "cat-Investments" }),
        );
    });

    it("says All done once every item is", () => {
        renderSection([line("Tithing", 300, 300)]);
        expect(screen.getByText("All done")).toBeInTheDocument();
    });

    it("prompts for an amount when nothing is set", () => {
        const { onAdd } = renderSection([line("Savings", 0)]);
        expect(screen.getByText("Nothing Yet")).toBeInTheDocument();
        expect(screen.queryByText("All done")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Add" }));
        expect(onAdd).toHaveBeenCalled();
    });
});
