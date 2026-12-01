import { describe, expect, it } from "vitest";
import { getGoalSuggestions } from "../milesGoalSuggestions";

describe("getGoalSuggestions", () => {
    it("mixes a bookable trip with the nearest out-of-reach ones", () => {
        const suggestions = getGoalSuggestions({
            airlineCode: "KF",
            convertibleMiles: 117_500,
            passengers: 2,
            ownerId: null,
        });
        expect(suggestions).toHaveLength(3);
        expect(suggestions.some((s) => s.tier.unlocked)).toBe(true);
        expect(suggestions.some((s) => !s.tier.unlocked)).toBe(true);
        const miles = suggestions.map((s) => s.draft.target_miles);
        expect(miles).toEqual([...miles].sort((a, b) => a - b));
    });

    it("names two-person goals and keeps the owner", () => {
        const [first] = getGoalSuggestions({
            airlineCode: "KF",
            convertibleMiles: 50_000,
            passengers: 2,
            ownerId: null,
        });
        expect(first.draft.name).toMatch(/ for 2$/);
        expect(first.draft.notes).toContain("KrisFlyer Round-trip Saver");

        const [solo] = getGoalSuggestions({
            airlineCode: "KF",
            convertibleMiles: 50_000,
            passengers: 1,
            ownerId: "member-1",
        });
        expect(solo.draft.name).not.toMatch(/ for 2$/);
        expect(solo.draft.owner_id).toBe("member-1");
    });

    it("returns nothing for an airline without award benchmarks", () => {
        expect(
            getGoalSuggestions({
                airlineCode: "NOPE",
                convertibleMiles: 10_000,
                passengers: 1,
                ownerId: null,
            }),
        ).toEqual([]);
    });
});
