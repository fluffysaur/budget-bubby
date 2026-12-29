/**
 * Set-aside checklist:
 * - which items show, their progress and order
 * - what tapping an open item prefills, and on which date
 * - the section's badge, tiles and empty state
 * - grouping by person, and when Home shows each person's items
 */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SetAsideSection } from "../src/components/budget/SetAsideSection";
import { PrivacyProvider } from "../src/context/PrivacyContext";
import { combineMonthlyBudgets } from "../src/lib/combineMonthlyBudgets";
import {
    consumeSetAsideLink,
    expensesPath,
    parseExpensesLink,
    setAsidePath,
} from "../src/lib/sectionPaths";
import {
    buildSetAsidePrefill,
    getHomeSetAsideGroups,
    getSetAsideDate,
    getSetAsideGroups,
    getSetAsideItems,
} from "../src/lib/setAside";
import type {
    HouseholdMember,
    MonthlyBudgetCategoryDetail,
    MonthlyBudgetDetail,
} from "../src/types/finance";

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

function budgetOf(
    ownerId: string,
    categories: MonthlyBudgetCategoryDetail[],
    month = "2026-11",
): MonthlyBudgetDetail {
    return {
        budget: {
            id: `mb-${ownerId}`,
            household_id: "hh-1",
            owner_id: ownerId,
            month,
            gross_salary: 5000,
            bonus: 0,
            cpf_deduction: 1000,
            taxes_deduction: 0,
            insurance_deduction: 0,
            after_deductions: 4000,
            is_locked: false,
        },
        categories,
        disposablePool: 4000,
        totalSpent: 0,
        totalRemaining: 4000,
    };
}

const memberOf = (id: string, name: string): HouseholdMember => ({
    id,
    household_id: "hh-1",
    display_name: name,
    role: "member",
    email: `${name.toLowerCase()}@example.com`,
});

const MEMBERS = [memberOf("mem-a", "Alex"), memberOf("mem-b", "Sam")];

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

describe("set aside link", () => {
    it("is recognised on Budget only and keeps a push's read keys", () => {
        const url = new URL(setAsidePath(), "https://app.test");
        expect(consumeSetAsideLink(url.pathname, url.search)).toBe("");
        expect(
            consumeSetAsideLink(url.pathname, `${url.search}&read=a%2Cb`),
        ).toBe("?read=a%2Cb");
        expect(consumeSetAsideLink("/spend/budget", "?read=a")).toBeNull();
        expect(consumeSetAsideLink("/spend/expenses", url.search)).toBeNull();
    });
});

describe("groups by person", () => {
    const combined = combineMonthlyBudgets(
        [
            budgetOf("mem-a", [
                line("Tithing", 300, 300),
                line("Savings", 600),
            ]),
            budgetOf("mem-b", [line("Tithing", 200, 50)]),
        ],
        "2026-11",
    )!;

    it("keeps each member's own amounts in Combined", () => {
        const groups = getSetAsideGroups(combined);
        expect(
            groups.map((g) => [
                g.ownerId,
                g.items.map((i) => [i.name, i.saved, i.target]),
            ]),
        ).toEqual([
            [
                "mem-a",
                [
                    ["Savings", 0, 600],
                    ["Tithing", 300, 300],
                ],
            ],
            ["mem-b", [["Tithing", 50, 200]]],
        ]);
    });

    it("leaves out a member with nothing to set aside", () => {
        const detail = combineMonthlyBudgets(
            [
                budgetOf("mem-a", [line("Savings", 0)]),
                budgetOf("mem-b", [line("Tithing", 200)]),
            ],
            "2026-11",
        )!;
        expect(getSetAsideGroups(detail).map((g) => g.ownerId)).toEqual([
            "mem-b",
        ]);
    });

    it("gives one group for a member's own budget", () => {
        const groups = getSetAsideGroups(
            budgetOf("mem-b", [line("Tithing", 200)]),
        );
        expect(groups.map((g) => g.ownerId)).toEqual(["mem-b"]);
    });

    describe("on Home", () => {
        const owners = (
            detail: MonthlyBudgetDetail,
            paydays: [string, number][],
            today: string,
        ) =>
            getHomeSetAsideGroups(detail, new Map(paydays), today).map(
                (g) => g.ownerId,
            );

        it("starts on each member's own payday", () => {
            const paydays: [string, number][] = [
                ["mem-a", 15],
                ["mem-b", 25],
            ];
            expect(owners(combined, paydays, "2026-11-14")).toEqual([]);
            expect(owners(combined, paydays, "2026-11-15")).toEqual(["mem-a"]);
            expect(owners(combined, paydays, "2026-11-25")).toEqual([
                "mem-a",
                "mem-b",
            ]);
        });

        it("treats a payday past the month's end as its last day", () => {
            const paydays: [string, number][] = [["mem-a", 31]];
            expect(owners(combined, paydays, "2026-11-29")).toEqual([]);
            expect(owners(combined, paydays, "2026-11-30")).toEqual(["mem-a"]);
        });

        it("hides a member once all their items are done", () => {
            const detail = combineMonthlyBudgets(
                [
                    budgetOf("mem-a", [line("Tithing", 300, 300)]),
                    budgetOf("mem-b", [line("Tithing", 200)]),
                ],
                "2026-11",
            )!;
            const paydays: [string, number][] = [
                ["mem-a", 1],
                ["mem-b", 1],
            ];
            expect(owners(detail, paydays, "2026-11-20")).toEqual(["mem-b"]);
        });

        it("hides unknown paydays and last month's budget", () => {
            expect(owners(combined, [["mem-b", 1]], "2026-11-20")).toEqual([
                "mem-b",
            ]);
            expect(owners(combined, [["mem-b", 1]], "2026-12-20")).toEqual([]);
        });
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
                    groups={getSetAsideGroups(budgetOf("mem-a", lines))}
                    members={MEMBERS}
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
            "mem-a",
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

    it("heads each person's tiles with their name and count in Combined", () => {
        const combined = combineMonthlyBudgets(
            [
                budgetOf("mem-a", [line("Tithing", 300, 300)]),
                budgetOf("mem-b", [line("Tithing", 200), line("Savings", 400)]),
            ],
            "2026-11",
        )!;
        const { onSelect } = renderSection([], {
            groups: getSetAsideGroups(combined),
            byPerson: true,
        });
        const alex = within(screen.getByTestId("set-aside-group-mem-a"));
        expect(alex.getByRole("heading", { name: "Alex" })).toBeVisible();
        expect(alex.getByText("All done")).toBeInTheDocument();
        const sam = within(screen.getByTestId("set-aside-group-mem-b"));
        expect(sam.getByText("0 of 2")).toBeInTheDocument();

        fireEvent.click(sam.getByRole("button", { name: /^Sam, Tithing/ }));
        expect(onSelect).toHaveBeenCalledWith(
            expect.objectContaining({ remaining: 200 }),
            "mem-b",
        );
    });
});
