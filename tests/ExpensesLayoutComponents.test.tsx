import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ExpenseTrendsCard } from "../src/components/expenses/ExpenseTrendsCard";
import { ActiveTagSummary } from "../src/components/expenses/ActiveTagSummary";
import { formatSGD } from "../src/lib/currency";
import { splitSpendByCategory } from "../src/lib/spendTags";
import {
    PrivacyProvider,
    PRIVACY_MASK,
    PRIVACY_STORAGE_KEY,
} from "../src/context/PrivacyContext";
import type {
    CategoryAverageMetric,
    Category,
    Expense,
    ExpenseTrendsSummary,
} from "../src/types/finance";

vi.mock("recharts", async (importOriginal) => {
    const original = await importOriginal<typeof import("recharts")>();
    return {
        ...original,
        ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
            <div style={{ width: 600, height: 140 }}>{children}</div>
        ),
    };
});

function cat(
    id: string,
    currentMonth: number,
    averageMonthly: number,
): CategoryAverageMetric {
    return {
        categoryId: id,
        categoryName: id,
        color: "#abcdef",
        currentMonth,
        averageMonthly,
    };
}

function trends(
    categoryAverages: CategoryAverageMetric[],
    withHistory = true,
): ExpenseTrendsSummary {
    return {
        monthlySeries: [
            "2026-06",
            "2026-07",
            "2026-08",
            "2026-09",
            "2026-10",
            "2026-11",
        ].map((month, i) => ({
            month,
            label: month,
            totalSpent: withHistory ? 100 * (i + 1) : 0,
            recurringSpent: 0,
            byCategory: {},
        })),
        averageMonthlyTotal: 300,
        rolling3MonthAvg: 400,
        rolling6MonthAvg: 350,
        currentMonthTotal: 600,
        vsAverageDelta: 200,
        categoryAverages,
    };
}

describe("ExpenseTrendsCard", () => {
    it("shows the change vs average as whole-percent text", () => {
        render(<ExpenseTrendsCard trends={trends([cat("a", 110, 100)])} />);
        // vsAverageDelta 200 on a 400 average
        expect(screen.getByTestId("trend-delta")).toHaveTextContent(
            "+50% vs avg S$400",
        );
    });

    it("lists the top 3 over-average categories by overage", () => {
        render(
            <ExpenseTrendsCard
                trends={trends([
                    cat("a", 110, 100), // +10
                    cat("b", 500, 300), // +200
                    cat("c", 260, 200), // +60
                    cat("d", 90, 100), // under
                    cat("e", 150, 100), // +50
                ])}
            />,
        );
        expect(screen.getByText("Over average")).toBeInTheDocument();
        expect(
            screen.getByLabelText("Spend over 6 months"),
        ).toBeInTheDocument();
        const items = screen.getAllByTestId(/^trend-cat-/);
        expect(items.map((i) => i.getAttribute("data-testid"))).toEqual([
            "trend-cat-b",
            "trend-cat-c",
            "trend-cat-e",
        ]);
        fireEvent.click(screen.getByRole("button", { name: "See all" }));
        expect(screen.getAllByTestId(/^trend-cat-/)).toHaveLength(5);
        fireEvent.click(screen.getByRole("button", { name: "Show less" }));
        expect(screen.getAllByTestId(/^trend-cat-/)).toHaveLength(3);
    });

    it("falls back to top categories when none are over", () => {
        render(
            <ExpenseTrendsCard
                trends={trends([
                    cat("a", 10, 100),
                    cat("b", 80, 100),
                    cat("c", 50, 100),
                    cat("d", 20, 100),
                ])}
            />,
        );
        expect(screen.getByText("Top categories")).toBeInTheDocument();
        const items = screen.getAllByTestId(/^trend-cat-/);
        expect(items.map((i) => i.getAttribute("data-testid"))).toEqual([
            "trend-cat-b",
            "trend-cat-c",
            "trend-cat-d",
        ]);
    });

    it("shows an empty state without history and omits categories", () => {
        render(<ExpenseTrendsCard trends={trends([], false)} />);
        expect(screen.getByText("No History")).toBeInTheDocument();
        expect(screen.queryByText("Top categories")).not.toBeInTheDocument();
    });
});

const categories = [
    { id: "food", name: "Food", color: "#111111" },
    { id: "fun", name: "Fun", color: "#222222" },
] as Category[];

function exp(
    id: string,
    date: string,
    amount: number,
    tags: string[],
    category_id = "food",
): Expense {
    return {
        id,
        household_id: "hh",
        payer_id: "m1",
        category_id,
        date,
        item: id,
        amount,
        is_shared: false,
        split_ratio: 0,
        settled: false,
        tags,
    } as Expense;
}

const expenses = [
    exp("1", "2026-09-01", 100, ["Reno"]),
    exp("2", "2026-11-02", 40, ["Trip"]),
    exp("3", "2026-11-03", 60.5, ["Trip"], "fun"),
];

describe("ActiveTagSummary", () => {
    const trip = expenses.slice(1);

    it("shows the total, count, scope and category legend", () => {
        render(
            <ActiveTagSummary
                expenses={trip}
                categories={categories}
                scopeLabel="Sep 2026 – Nov 2026"
            />,
        );
        const summary = screen.getByTestId("active-tag-summary");
        expect(within(summary).getByText(formatSGD(100.5))).toBeInTheDocument();
        expect(summary).toHaveTextContent("2 expenses");
        expect(summary).toHaveTextContent("Sep 2026 – Nov 2026");
        expect(within(summary).getByText("Fun")).toBeInTheDocument();
        expect(within(summary).getByText("Food")).toBeInTheDocument();
        expect(within(summary).queryByText(formatSGD(60.5))).toBeNull();
    });

    it("toggles category amounts from the bar", () => {
        render(<ActiveTagSummary expenses={trip} categories={categories} />);
        const toggle = screen.getByRole("button", {
            name: "Show category amounts",
        });
        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByText(formatSGD(60.5))).toBeInTheDocument();
        expect(screen.getByText(formatSGD(40))).toBeInTheDocument();
        fireEvent.click(toggle);
        expect(screen.queryByText(formatSGD(60.5))).toBeNull();
    });

    it("masks every amount in privacy mode", () => {
        localStorage.setItem(PRIVACY_STORAGE_KEY, "1");
        render(
            <PrivacyProvider>
                <ActiveTagSummary expenses={trip} categories={categories} />
            </PrivacyProvider>,
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Show category amounts" }),
        );
        const summary = screen.getByTestId("active-tag-summary");
        expect(summary.innerHTML).not.toMatch(/100\.5|60\.5|S\$/);
        expect(within(summary).getAllByText(PRIVACY_MASK)).toHaveLength(3);
        localStorage.removeItem(PRIVACY_STORAGE_KEY);
    });

    it("renders nothing when the ledger is empty", () => {
        render(<ActiveTagSummary expenses={[]} categories={categories} />);
        expect(screen.queryByTestId("active-tag-summary")).toBeNull();
    });
});

describe("splitSpendByCategory", () => {
    const many = ["a", "b", "c", "d", "e"].map(
        (id) => ({ id, name: id.toUpperCase(), color: "#111111" }) as Category,
    );

    it("folds the smallest and uncategorised spend into Other", () => {
        const slices = splitSpendByCategory(
            [
                exp("1", "2026-11-01", 50, [], "a"),
                exp("2", "2026-11-01", 40, [], "b"),
                exp("3", "2026-11-01", 30, [], "c"),
                exp("4", "2026-11-01", 20, [], "d"),
                exp("5", "2026-11-01", 10, [], "e"),
                exp("6", "2026-11-01", 5, [], "missing"),
            ],
            many,
        );
        expect(slices.map((s) => [s.name, s.amount])).toEqual([
            ["A", 50],
            ["B", 40],
            ["C", 30],
            ["Other", 35],
        ]);
    });

    it("uses the member's own category for a shared expense", () => {
        const shared = {
            ...exp("1", "2026-11-01", 50, [], "a"),
            is_shared: true,
            split_ratio: 0.5,
            partner_category_id: "b",
        };
        expect(splitSpendByCategory([shared], many, "m2")[0].name).toBe("B");
        expect(splitSpendByCategory([shared], many, "m1")[0].name).toBe("A");
        expect(splitSpendByCategory([shared], many)[0].name).toBe("A");
    });
});
