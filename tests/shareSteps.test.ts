import { describe, expect, it } from "vitest";
import { formatShare, snapShare, stepShare } from "../src/lib/shareSteps";

describe("5% share steps", () => {
    it.each([
        [17, 1, 100, 20],
        [17, -1, 100, 15],
        [15, 1, 100, 20],
        [15, -1, 100, 10],
        // Float noise from a saved plan still counts as 15
        [14.99999999, -1, 100, 10],
        [15.00000001, 1, 100, 20],
        [3, -1, 100, 0],
        [26, 1, 28, 28],
        // Already past the limit: + must not pull the share down
        [40, 1, 30, 40],
        [98, 1, 100, 100],
    ] as const)("%s going %s (max %s) gives %s", (from, dir, max, to) => {
        expect(stepShare(from, dir, max)).toBe(to);
    });

    it("snaps to the nearest 5%", () => {
        expect([0, 2.4, 2.6, 17, 58].map(snapShare)).toEqual([0, 0, 5, 15, 60]);
    });

    it("shows up to two decimals", () => {
        expect([15, 6.9633].map(formatShare)).toEqual(["15%", "6.96%"]);
    });
});
