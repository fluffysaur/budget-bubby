/**
 * The one figure and ring a goal row shows: what's left to fill until the goal
 * is fully covered, then what's left to spend.
 */

import type { RoadmapGoalResult } from "./roadmap";

export type GoalFigureLabel =
    "left to fill" | "left to spend" | "over" | "spent" | "target";

export interface GoalFigure {
    amount: number;
    label: GoalFigureLabel;
    /** How full the ring is, 0-100. */
    ringPct: number;
    ringTone: "fill" | "spend" | "over";
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** `target` and `spend` are already scaled to the member's share, like `plan`. */
export function getGoalFigure(
    target: number,
    spend: number,
    /** Null once the goal is Done. */
    plan: Pick<
        RoadmapGoalResult,
        "stillNeeded" | "fundedToday" | "progress" | "status"
    > | null,
): GoalFigure {
    if (!plan) {
        return spend > 0
            ? { amount: spend, label: "spent", ringPct: 100, ringTone: "spend" }
            : { amount: target, label: "target", ringPct: 100, ringTone: "spend" };
    }

    const left = round2(target - spend);
    if (left < 0) {
        return { amount: -left, label: "over", ringPct: 100, ringTone: "over" };
    }

    const isShort = plan.status === "short";
    const leftToFill = round2(plan.stillNeeded - plan.fundedToday);
    if (leftToFill > 0) {
        return {
            amount: leftToFill,
            label: "left to fill",
            ringPct: plan.progress * 100,
            ringTone: isShort ? "over" : "fill",
        };
    }
    return {
        amount: left,
        label: "left to spend",
        ringPct: target > 0 ? (left / target) * 100 : 0,
        ringTone: isShort ? "over" : "spend",
    };
}
