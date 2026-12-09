import { describe, expect, it } from "vitest";
import {
    goalVisibleToMember,
    memberGoalShare,
    memberSharePct,
    normalizeMemberSplits,
    splitsFromPct,
} from "../goalShares";
import type { Expense, SavingsGoal } from "../../types/finance";

const A = "member-a";
const B = "member-b";
const MEMBERS = [A, B];

function goal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
    return {
        id: "g1",
        household_id: "h1",
        owner_id: null,
        title: "Trip",
        target_amount: 1000,
        target_date: "2027-06-01",
        emoji: "✈️",
        status: "on_track",
        ...overrides,
    };
}

function expense(overrides: Partial<Expense> = {}): Expense {
    return {
        id: "e1",
        household_id: "h1",
        payer_id: A,
        date: "2026-12-01",
        item: "Flights",
        amount: 200,
        is_shared: true,
        split_ratio: 0.5,
        goal_id: "g1",
        ...overrides,
    } as Expense;
}

describe("normalizeMemberSplits", () => {
    it("returns null for empty, missing or invalid input", () => {
        expect(normalizeMemberSplits(null)).toBeNull();
        expect(normalizeMemberSplits(undefined)).toBeNull();
        expect(normalizeMemberSplits({})).toBeNull();
        expect(normalizeMemberSplits({ [A]: Number.NaN, [B]: 50 })).toBeNull();
        expect(normalizeMemberSplits({ [A]: -10, [B]: 110 })).toBeNull();
    });

    it("returns null for an even split", () => {
        expect(normalizeMemberSplits({ [A]: 50, [B]: 50 })).toBeNull();
    });

    it("rounds to whole percent and rejects sums other than 100", () => {
        expect(normalizeMemberSplits({ [A]: 60.4, [B]: 39.6 })).toEqual({
            [A]: 60,
            [B]: 40,
        });
        expect(normalizeMemberSplits({ [A]: 60, [B]: 30 })).toBeNull();
    });
});

describe("splitsFromPct", () => {
    it("gives the second member the remainder and nulls an even split", () => {
        expect(splitsFromPct(MEMBERS, 70)).toEqual({ [A]: 70, [B]: 30 });
        expect(splitsFromPct(MEMBERS, 50)).toBeNull();
    });

    it("returns null without exactly two members", () => {
        expect(splitsFromPct([A], 70)).toBeNull();
    });
});

describe("memberSharePct", () => {
    it("gives an individual goal wholly to its owner", () => {
        const g = goal({ owner_id: A });
        expect(memberSharePct(g, A, MEMBERS)).toBe(100);
        expect(memberSharePct(g, B, MEMBERS)).toBe(0);
    });

    it("splits a household goal evenly by default", () => {
        expect(memberSharePct(goal(), A, MEMBERS)).toBe(50);
        expect(memberSharePct(goal(), B, MEMBERS)).toBe(50);
    });

    it("uses stored splits", () => {
        const g = goal({ member_splits: { [A]: 70, [B]: 30 } });
        expect(memberSharePct(g, A, MEMBERS)).toBe(70);
        expect(memberSharePct(g, B, MEMBERS)).toBe(30);
    });

    it("falls back to even when splits don't cover the members", () => {
        const g = goal({ member_splits: { [A]: 70, other: 30 } });
        expect(memberSharePct(g, A, MEMBERS)).toBe(50);
    });

    it("gives a solo household the whole goal", () => {
        expect(memberSharePct(goal(), A, [A])).toBe(100);
    });
});

describe("memberGoalShare", () => {
    it("scales target and nets the member's share of goal spend", () => {
        const g = goal({ member_splits: { [A]: 70, [B]: 30 } });
        const spends = [
            expense({ amount: 200, payer_id: A, split_ratio: 0.3 }),
            expense({ id: "e2", amount: 100, payer_id: B, is_shared: false }),
            expense({ id: "e3", amount: 50, goal_id: "other" }),
        ];
        expect(memberGoalShare(g, A, MEMBERS, spends)).toEqual({
            pct: 70,
            target: 700,
            spent: 140,
        });
        expect(memberGoalShare(g, B, MEMBERS, spends)).toEqual({
            pct: 30,
            target: 300,
            spent: 160,
        });
    });
});

describe("goalVisibleToMember", () => {
    it("shows household goals and the member's own goals only", () => {
        expect(goalVisibleToMember(goal(), A)).toBe(true);
        expect(goalVisibleToMember(goal({ owner_id: A }), A)).toBe(true);
        expect(goalVisibleToMember(goal({ owner_id: B }), A)).toBe(false);
    });
});
