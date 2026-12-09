/**
 * Who owns how much of a savings goal. An individual goal (owner_id set)
 * belongs wholly to its owner; a household goal is split between members by
 * `member_splits` (whole percent), evenly when that is null.
 */

import type {
    Expense,
    GoalMemberSplits,
    SavingsGoal,
} from "../types/finance";
import { getMemberExpenseShare } from "./financialFormulas";

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Clean stored or typed splits: whole percent, non-negative, summing to 100.
 * Returns null for an even split or anything invalid, so null always means
 * "split evenly".
 */
export function normalizeMemberSplits(
    splits: GoalMemberSplits | null | undefined,
): GoalMemberSplits | null {
    if (!splits || typeof splits !== "object") return null;
    const entries = Object.entries(splits);
    if (entries.length === 0) return null;
    const out: GoalMemberSplits = {};
    for (const [id, raw] of entries) {
        const pct = Math.round(Number(raw));
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) return null;
        out[id] = pct;
    }
    const values = Object.values(out);
    if (values.reduce((a, b) => a + b, 0) !== 100) return null;
    if (values.every((v) => v === values[0])) return null;
    return out;
}

/** Splits for a two-member household where the first member takes `firstPct`. */
export function splitsFromPct(
    memberIds: string[],
    firstPct: number,
): GoalMemberSplits | null {
    if (memberIds.length !== 2) return null;
    const first = Math.min(100, Math.max(0, Math.round(firstPct)));
    return normalizeMemberSplits({
        [memberIds[0]]: first,
        [memberIds[1]]: 100 - first,
    });
}

/** The member's share of the goal in percent (0-100). */
export function memberSharePct(
    goal: Pick<SavingsGoal, "owner_id" | "member_splits">,
    memberId: string,
    memberIds: string[],
): number {
    if (goal.owner_id) return goal.owner_id === memberId ? 100 : 0;
    if (!memberIds.includes(memberId)) return 0;
    const splits = normalizeMemberSplits(goal.member_splits);
    const covers =
        splits &&
        memberIds.length === Object.keys(splits).length &&
        memberIds.every((id) => id in splits);
    if (covers) return splits[memberId];
    return round2(100 / memberIds.length);
}

export interface MemberGoalShare {
    /** Share of the goal in percent. */
    pct: number;
    /** The member's part of the target amount. */
    target: number;
    /** The member's effective share of spends tagged to this goal. */
    spent: number;
}

/** The member's share of a goal's target and of the spends tagged to it. */
export function memberGoalShare(
    goal: SavingsGoal,
    memberId: string,
    memberIds: string[],
    expenses: Expense[],
): MemberGoalShare {
    const pct = memberSharePct(goal, memberId, memberIds);
    const spent = expenses
        .filter((e) => e.goal_id === goal.id)
        .reduce(
            (sum, e) => sum + getMemberExpenseShare(e, memberId, memberId),
            0,
        );
    return {
        pct,
        target: round2((Number(goal.target_amount) || 0) * (pct / 100)),
        spent: round2(spent),
    };
}

/** Member view shows household goals and the member's own individual goals. */
export function goalVisibleToMember(
    goal: Pick<SavingsGoal, "owner_id">,
    memberId: string | undefined,
): boolean {
    return !goal.owner_id || goal.owner_id === memberId;
}
