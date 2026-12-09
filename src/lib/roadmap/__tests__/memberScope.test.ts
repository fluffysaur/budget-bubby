import { describe, expect, it } from "vitest";
import { scopeRoadmapToMember } from "../memberScope";
import type {
    Account,
    AccountSnapshot,
    BonusEvent,
    CreditCardStatement,
    Expense,
    MonthlyBudgetHistoryRow,
    RecurringItem,
    SavingsGoal,
} from "../../../types/finance";

const A = "member-a";
const B = "member-b";
const MEMBERS = [A, B];

const account = (id: string, owner: string, is_joint = false) =>
    ({ id, owner_id: owner, is_joint }) as Account;

const goal = (overrides: Partial<SavingsGoal>): SavingsGoal => ({
    id: "g",
    household_id: "h",
    owner_id: null,
    title: "Goal",
    target_amount: 1000,
    target_date: "2027-06-01",
    emoji: "🎯",
    status: "on_track",
    ...overrides,
});

const data = {
    accounts: [
        account("a-own", A),
        account("a-joint", A, true),
        account("b-own", B),
    ],
    snapshots: [
        { account_id: "a-own" },
        { account_id: "a-joint" },
        { account_id: "b-own" },
    ] as AccountSnapshot[],
    statements: [
        { id: "s1", card: { owner_id: A } },
        { id: "s2", card: { owner_id: B } },
    ] as CreditCardStatement[],
    goals: [
        goal({ id: "hh", member_splits: { [A]: 70, [B]: 30 }, cpf_oa_cap: 500 }),
        goal({ id: "mine", owner_id: A }),
        goal({ id: "theirs", owner_id: B }),
        goal({ id: "none", member_splits: { [A]: 0, [B]: 100 } }),
    ],
    expenses: [
        {
            id: "e1",
            payer_id: B,
            amount: 100,
            is_shared: true,
            split_ratio: 0.4,
            category_id: "food-b",
            partner_category_id: "food-a",
        },
        { id: "e2", payer_id: B, amount: 50, is_shared: false },
    ] as Expense[],
    recurringItems: [
        { id: "r1", owner_id: A },
        { id: "r2", owner_id: B },
    ] as RecurringItem[],
    bonusEvents: [
        { id: "b1", recipient_id: A },
        { id: "b2", recipient_id: B },
    ] as BonusEvent[],
    rows: [
        { budget: { owner_id: A }, categories: [] },
        { budget: { owner_id: B }, categories: [] },
    ] as unknown as MonthlyBudgetHistoryRow[],
};

describe("scopeRoadmapToMember", () => {
    const scoped = scopeRoadmapToMember(data, A, MEMBERS);

    it("keeps only the member's personal accounts and their snapshots", () => {
        expect(scoped.accounts.map((a) => a.id)).toEqual(["a-own"]);
        expect(scoped.snapshots.map((s) => s.account_id)).toEqual(["a-own"]);
    });

    it("keeps the member's card statements, recurring items, bonuses and budgets", () => {
        expect(scoped.statements.map((s) => s.id)).toEqual(["s1"]);
        expect(scoped.recurringItems.map((r) => r.id)).toEqual(["r1"]);
        expect(scoped.bonusEvents.map((b) => b.id)).toEqual(["b1"]);
        expect(scoped.rows).toHaveLength(1);
        expect(scoped.rows[0].budget.owner_id).toBe(A);
    });

    it("scales household goals to the member's share and drops others' goals", () => {
        expect(scoped.goals.map((g) => g.id)).toEqual(["hh", "mine"]);
        const hh = scoped.goals[0];
        expect(hh.target_amount).toBe(700);
        expect(hh.cpf_oa_cap).toBe(350);
        expect(scoped.goals[1].target_amount).toBe(1000);
    });

    it("counts expenses at the member's share and category", () => {
        expect(scoped.expenses).toHaveLength(1);
        expect(scoped.expenses[0].amount).toBe(40);
        expect(scoped.expenses[0].category_id).toBe("food-a");
    });
});
