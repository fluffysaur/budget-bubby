/** Figures a goal's row and sheet share. */

import { getGoalFigure } from "../../lib/goalFigure";
import type { RoadmapGoalResult } from "../../lib/roadmap";
import type { Expense, SavingsGoal } from "../../types/finance";
import type { BadgeVariant } from "../ui/Badge";

/**
 * Member view of a household goal: the member's share. The amounts shown are
 * scaled to this share and a caption names the household target.
 */
export interface GoalShare {
    pct: number;
    householdTarget: number;
    spent: number;
}

/** Only goals that need attention get a badge. */
const ATTENTION_BADGES: Partial<
    Record<
        RoadmapGoalResult["status"],
        { label: string; variant: BadgeVariant }
    >
> = {
    short: { label: "Short", variant: "over" },
    overdue: { label: "Paid for?", variant: "due" },
};

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function getGoalView(
    goal: SavingsGoal,
    plan: RoadmapGoalResult | undefined,
    linkedExpenses: readonly Expense[],
    share: GoalShare | undefined,
) {
    const isDone = goal.status === "achieved" || !plan;
    const status = isDone ? null : plan.status;
    const targetAmount = share
        ? round2(Math.max(0, share.householdTarget) * (share.pct / 100))
        : round2(Math.max(0, goal.target_amount));
    const linkedSpend = round2(
        linkedExpenses.reduce((sum, e) => sum + e.amount, 0),
    );
    const goalSpend = share ? round2(share.spent) : linkedSpend;
    return {
        isDone,
        status,
        badge: status ? ATTENTION_BADGES[status] : undefined,
        targetAmount,
        linkedSpend,
        goalSpend,
        figure: getGoalFigure(targetAmount, goalSpend, isDone ? null : plan),
    };
}
