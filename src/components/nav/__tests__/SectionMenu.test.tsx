import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { MemoryRouter } from "react-router-dom";
import { PrivacyProvider } from "../../../context/PrivacyContext";
import { SectionMenu } from "../SectionMenu";

const { data, query } = vi.hoisted(() => {
    const data = {
        queries: {} as Record<string, unknown>,
        roadmap: { verdict: "none", shortfallPerMonth: 0 },
    };
    const query = (name: string) => () => ({
        data: data.queries[name],
        isLoading: false,
        isPlaceholderData: false,
    });
    return { data, query };
});

vi.mock("../../../context/HouseholdContext", () => ({
    useHousehold: () => ({
        perspective: "household",
        activeMember: { id: "mem-1" },
        members: [{ id: "mem-1", display_name: "Alex" }],
    }),
}));
vi.mock("../../../hooks/useCurrentMonth", () => ({
    useCurrentMonth: () => "2026-11",
    useToday: () => "2026-11-20",
}));
vi.mock("../../../lib/dateUtils", async (original) => ({
    ...(await original<typeof import("../../../lib/dateUtils")>()),
    getTodayDateString: () => "2026-11-20",
}));
vi.mock("../../../hooks/useRoadmap", () => ({
    useRoadmap: () => ({ isLoading: false, result: data.roadmap }),
}));
vi.mock("../../../hooks/useGoalsFunded", () => ({
    useGoalsFunded: () => ({ status: "ready", saved: 50, target: 100 }),
}));
vi.mock("../../../hooks/finance/accounts", () => ({
    useAccountsQuery: query("accounts"),
}));
vi.mock("../../../hooks/finance/budget", () => ({
    useBudgetDetailQuery: query("budget"),
    useBudgetHistoryQuery: query("history"),
    useRecurringItemsQuery: query("recurring"),
}));
vi.mock("../../../hooks/finance/cards", () => ({
    useCreditCardsQuery: query("cards"),
    useCreditCardStatementsQuery: query("statements"),
}));
vi.mock("../../../hooks/finance/categories", () => ({
    useCategoriesQuery: query("categories"),
}));
vi.mock("../../../hooks/finance/expenses", () => ({
    useExpensesQuery: query("expenses"),
}));
vi.mock("../../../hooks/finance/goals", () => ({
    useGoalsQuery: query("goals"),
}));
vi.mock("../../../hooks/finance/sharedHalves", () => ({
    useSortSummary: query("inbox"),
}));
vi.mock("../../../hooks/finance/miles", () => ({
    useMilesPoolsQuery: query("pools"),
}));
vi.mock("../../../hooks/finance/piggy", () => ({
    usePiggyBanksQuery: query("piggy"),
}));
vi.mock("../../../hooks/finance/settleUps", () => ({
    useBonusEventsQuery: query("bonus"),
}));

const renderMenu = (section: "spend" | "accounts" | "plan") =>
    render(
        <LazyMotion features={domAnimation} strict>
            <PrivacyProvider>
                <MemoryRouter>
                    <SectionMenu section={section} />
                </MemoryRouter>
            </PrivacyProvider>
        </LazyMotion>,
    );

const row = (name: RegExp) => screen.getByRole("link", { name });

const card = (id: string) => ({
    id,
    name: `Card ${id}`,
    is_active: true,
    billing_day: 1,
    due_day: 25,
});
const statement = (cardId: string, month: string, due: string) => ({
    id: `${cardId}-${month}`,
    card_id: cardId,
    month,
    due_date: due,
    statement_amount: 100,
    is_paid: false,
});

beforeEach(() => {
    data.queries = {
        accounts: [],
        budget: { spendableRemaining: 100, spendableAllocated: 500 },
        history: [],
        recurring: [],
        cards: [],
        statements: [],
        categories: [],
        expenses: [],
        goals: [],
        inbox: { available: true, pendingCount: 0 },
        pools: { pools: [] },
        piggy: { piggies: [], coins: [] },
        bonus: { events: [] },
    };
    data.roadmap = { verdict: "none", shortfallPerMonth: 0 };
});

describe("SectionMenu", () => {
    it("still counts the unpaid bill of a closed card", () => {
        const closed = {
            ...card("c1"),
            is_active: false,
            closed_at: "2026-11-02",
        };
        data.queries.cards = [closed];
        data.queries.statements = [
            { ...statement("c1", "2026-11", "2026-11-18"), card: closed },
        ];
        renderMenu("accounts");
        const cards = row(/credit cards/i);
        expect(cards).toHaveTextContent("S$100");
        expect(cards).toHaveTextContent("1 overdue");
    });

    it("shows only rows on the Accounts menu, with Balances first", () => {
        renderMenu("accounts");
        expect(screen.queryByTestId("net-worth-header")).toBeNull();
        expect(screen.getAllByRole("link")[0]).toHaveTextContent(/^Balances/);
    });

    it("has no To sort bar on the Spend menu", () => {
        data.queries.inbox = { available: true, pendingCount: 3 };
        renderMenu("spend");
        expect(screen.queryByTestId("sort-alert")).toBeNull();
        expect(row(/^Expenses/)).toHaveTextContent("3 to sort");
    });

    it("adds no pill when nothing needs attention", () => {
        renderMenu("spend");
        expect(row(/^Expenses/)).not.toHaveTextContent("to sort");
        expect(row(/^Budget/)).not.toHaveTextContent("Over budget");
    });

    it("flags an overspent budget", () => {
        data.queries.budget = {
            spendableRemaining: -5,
            spendableAllocated: 500,
        };
        renderMenu("spend");
        expect(row(/^Budget/)).toHaveTextContent("Over budget");
    });

    it("counts cards due within 7 days", () => {
        data.queries.cards = [card("a")];
        data.queries.statements = [statement("a", "2026-11", "2026-11-27")];
        renderMenu("accounts");
        expect(row(/^Credit Cards/)).toHaveTextContent("1 due soon");
    });

    it("says nothing about a card due later", () => {
        data.queries.cards = [card("a")];
        data.queries.statements = [statement("a", "2026-11", "2026-11-28")];
        renderMenu("accounts");
        expect(row(/^Credit Cards/)).not.toHaveTextContent(/due|overdue/);
    });

    it("puts overdue cards ahead of those due soon", () => {
        data.queries.cards = [card("a")];
        data.queries.statements = [
            statement("a", "2026-10", "2026-11-19"),
            statement("a", "2026-11", "2026-11-22"),
        ];
        renderMenu("accounts");
        expect(row(/^Credit Cards/)).toHaveTextContent("1 overdue");
        expect(row(/^Credit Cards/)).not.toHaveTextContent("due soon");
    });

    it("flags miles about to expire", () => {
        data.queries.pools = {
            pools: [
                {
                    id: "p",
                    kind: "bank",
                    name: "Points",
                    balance: 1000,
                    unit_label: "points",
                    conversion_rules: [],
                    never_expires: false,
                    next_expiry_date: "2026-12-01",
                },
            ],
        };
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-20T12:00:00+08:00"));
        renderMenu("accounts");
        vi.useRealTimers();
        expect(row(/^Miles/)).toHaveTextContent("Expiring soon");
    });

    it("shows the roadmap's shortfall only when off track", () => {
        data.roadmap = { verdict: "short", shortfallPerMonth: 119.5 };
        renderMenu("plan");
        expect(row(/^Goals/)).toHaveTextContent("Short S$120/mo");
    });

    it("says nothing about goals on track", () => {
        data.roadmap = { verdict: "on_track", shortfallPerMonth: 0 };
        renderMenu("plan");
        expect(row(/^Goals/)).not.toHaveTextContent(/Short|On track/);
    });

    it("flags a full piggy", () => {
        data.queries.piggy = {
            piggies: [
                { id: "p1", owner_id: null, name: "Japan", target_amount: 10 },
            ],
            coins: [{ id: "c", piggy_id: "p1", amount: 10 }],
        };
        renderMenu("plan");
        expect(row(/^Piggy/)).toHaveTextContent("Full");
    });
});
