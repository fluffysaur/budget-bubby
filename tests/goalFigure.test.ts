import { describe, expect, it } from "vitest";
import { getGoalFigure } from "../src/lib/goalFigure";

const plan = (
    stillNeeded: number,
    fundedToday: number,
    status: "funded" | "on_track" | "short" | "overdue" = "on_track",
    progress = 0.5,
) => ({ stillNeeded, fundedToday, status, progress });

describe("getGoalFigure", () => {
    it.each([
        [
            "filling",
            [8000, 0, plan(8000, 4800, "on_track", 0.6)],
            { amount: 3200, label: "left to fill", ringPct: 60, ringTone: "fill" },
        ],
        [
            "filling, already part spent",
            [8000, 1000, plan(7000, 3000, "on_track", 0.5)],
            { amount: 4000, label: "left to fill", ringPct: 50, ringTone: "fill" },
        ],
        [
            "filled",
            [8000, 0, plan(8000, 8000, "funded", 1)],
            { amount: 8000, label: "left to spend", ringPct: 100, ringTone: "spend" },
        ],
        [
            "filled, part spent",
            [8000, 6000, plan(2000, 2000, "funded", 1)],
            { amount: 2000, label: "left to spend", ringPct: 25, ringTone: "spend" },
        ],
        [
            "exactly spent",
            [8000, 8000, plan(0, 0, "funded", 1)],
            { amount: 0, label: "left to spend", ringPct: 0, ringTone: "spend" },
        ],
        [
            "overspent",
            [900, 1020.1, plan(0, 0, "funded", 1)],
            { amount: 120.1, label: "over", ringPct: 100, ringTone: "over" },
        ],
        [
            "short",
            [2400, 0, plan(2400, 960, "short", 0.4)],
            { amount: 1440, label: "left to fill", ringPct: 40, ringTone: "over" },
        ],
        [
            "short later, but covered today",
            [2400, 0, plan(2400, 2400, "short", 1)],
            { amount: 2400, label: "left to spend", ringPct: 100, ringTone: "over" },
        ],
        [
            "overdue and covered",
            [1000, 400, plan(600, 600, "overdue", 1)],
            { amount: 600, label: "left to spend", ringPct: 60, ringTone: "spend" },
        ],
        [
            "done",
            [8000, 7650, null],
            { amount: 7650, label: "spent", ringPct: 100, ringTone: "spend" },
        ],
        [
            "done with nothing spent",
            [8000, 0, null],
            { amount: 8000, label: "target", ringPct: 100, ringTone: "spend" },
        ],
        [
            "no target",
            [0, 0, plan(0, 0, "funded", 1)],
            { amount: 0, label: "left to spend", ringPct: 0, ringTone: "spend" },
        ],
    ] as const)("%s", (_name, [target, spend, p], expected) => {
        expect(getGoalFigure(target, spend, p)).toEqual(expected);
    });

    it("treats less than a cent left to fill as filled", () => {
        expect(getGoalFigure(100, 0, plan(100, 99.999)).label).toBe(
            "left to spend",
        );
    });
});
