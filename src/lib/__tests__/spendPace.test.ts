import { describe, it, expect } from "vitest";
import { cumulativeByDay, getMonthPace } from "../spendPace";

describe("getMonthPace", () => {
    it("counts today as passed and as a day left", () => {
        expect(getMonthPace("2026-11", "2026-11-15")).toEqual({
            elapsed: 0.5,
            daysLeft: 16,
        });
        expect(getMonthPace("2026-11", "2026-11-30")).toEqual({
            elapsed: 1,
            daysLeft: 1,
        });
    });

    it("is null for any other month", () => {
        expect(getMonthPace("2026-10", "2026-11-15")).toBeNull();
        expect(getMonthPace("2026-12", "2026-11-15")).toBeNull();
    });
});

describe("cumulativeByDay", () => {
    const entries = [
        { date: "2026-11-01", amount: 10.1 },
        { date: "2026-11-03", amount: 5.2 },
        { date: "2026-11-03", amount: 1 },
        { date: "2026-11-20", amount: 99 },
        { date: "2026-10-31", amount: 50 },
    ];

    it("adds up day by day and stops at today", () => {
        expect(cumulativeByDay(entries, "2026-11", "2026-11-04")).toEqual([
            10.1, 10.1, 16.3, 16.3,
        ]);
    });

    it("covers the whole of a past month and nothing of a future one", () => {
        const past = cumulativeByDay(entries, "2026-11", "2026-12-02");
        expect(past).toHaveLength(30);
        expect(past.at(-1)).toBe(115.3);
        expect(cumulativeByDay(entries, "2026-12", "2026-11-04")).toEqual([]);
    });
});
