/**
 * How much of the active goals is funded, on the Roadmap's terms: already
 * spent on the goal plus what today's pool and CPF OA cover. Shared by the
 * Plan menu and Goals so both show the same figure.
 */

import type { RoadmapResult } from "./types";

export interface GoalsFunded {
    saved: number;
    target: number;
    count: number;
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

/** Null when there is no active goal with a target. */
export function summarizeGoalsFunded(
    goals: RoadmapResult["goals"],
): GoalsFunded | null {
    const counted = goals.filter((g) => g.goal.targetAmount > 0);
    if (counted.length === 0) return null;
    return {
        // `progress` stops at 1, so an overspent goal can't fund another
        saved: round2(
            counted.reduce((s, g) => s + g.progress * g.goal.targetAmount, 0),
        ),
        target: round2(counted.reduce((s, g) => s + g.goal.targetAmount, 0)),
        count: counted.length,
    };
}
