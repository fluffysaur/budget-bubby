import { describe, expect, it } from "vitest";
import { smoothPath, toCurvePoints } from "../curvePath";

describe("toCurvePoints", () => {
    it("spreads values across the box with the largest at the top", () => {
        expect(toCurvePoints([10, 30, 20], 100, 40)).toEqual([
            { x: 0, y: 40 },
            { x: 50, y: 0 },
            { x: 100, y: 20 },
        ]);
    });

    it("runs flat values through the middle", () => {
        expect(toCurvePoints([5, 5], 100, 40).map((p) => p.y)).toEqual([
            20, 20,
        ]);
    });
});

describe("smoothPath", () => {
    it("needs two points", () => {
        expect(smoothPath([])).toBe("");
        expect(smoothPath([{ x: 0, y: 0 }])).toBe("");
    });

    it("passes through every point", () => {
        const path = smoothPath(toCurvePoints([10, 30, 20], 100, 40));
        expect(path).toMatch(/^M0,40 C.* 50,0 C.* 100,20$/);
    });

    it("never overshoots the values it joins", () => {
        const points = toCurvePoints([0, 1, 100, 100, 20, 21], 100, 40);
        const curves = smoothPath(points).split(" C").slice(1);
        curves.forEach((curve, i) => {
            const ys = curve.split(" ").map((xy) => Number(xy.split(",")[1]));
            const low = Math.min(points[i].y, points[i + 1].y) - 0.01;
            const high = Math.max(points[i].y, points[i + 1].y) + 0.01;
            ys.forEach((y) => {
                expect(y).toBeGreaterThanOrEqual(low);
                expect(y).toBeLessThanOrEqual(high);
            });
        });
    });
});
