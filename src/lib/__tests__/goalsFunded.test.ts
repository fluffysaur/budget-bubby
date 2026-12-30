import { describe, expect, it } from "vitest";
import { summarizeGoalsFunded } from "../roadmap/goalsFunded";
import type { RoadmapGoalResult } from "../roadmap/types";

function goal(targetAmount: number, progress: number): RoadmapGoalResult {
    return { goal: { targetAmount }, progress } as RoadmapGoalResult;
}

describe("summarizeGoalsFunded", () => {
    it("adds what each goal has covered against its target", () => {
        expect(
            summarizeGoalsFunded([goal(1000, 0.5), goal(3000, 0.25)]),
        ).toEqual({ saved: 1250, target: 4000, count: 2 });
    });

    it("is null without a goal to fund", () => {
        expect(summarizeGoalsFunded([])).toBeNull();
        expect(summarizeGoalsFunded([goal(0, 1)])).toBeNull();
    });
});
