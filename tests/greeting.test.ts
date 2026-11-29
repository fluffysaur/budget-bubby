import { describe, it, expect } from "vitest";
import {
    pickGreeting,
    timeBandKey,
    timeOfDayGreeting,
} from "../src/lib/bubby/greeting";

describe("pickGreeting", () => {
    const base = {
        mood: "normal" as const,
        loggedToday: true,
        bothFedToday: false,
        minutes: 16 * 60,
        checkinMinutes: 18 * 60,
    };

    it("picks lines in priority order", () => {
        expect(pickGreeting({ ...base, mood: "rumbly" }).text).toBe(
            "Snack time? 🍤",
        );
        expect(pickGreeting({ ...base, mood: "missyou" }).text).toBe(
            "Over here! 🐧",
        );
        expect(
            pickGreeting({ ...base, loggedToday: false, minutes: 19 * 60 })
                .text,
        ).toBe("Log today?");
        expect(pickGreeting({ ...base, minutes: 8 * 60 }).text).toBe(
            "Fresh start ☕",
        );
        expect(pickGreeting({ ...base, minutes: 12 * 60 }).text).toBe(
            "Makan time?",
        );
        expect(pickGreeting({ ...base, bothFedToday: true }).text).toBe(
            "Both fed ✓",
        );
        expect(pickGreeting(base).text).toBe("Hi again!");
    });
});

describe("pickGreeting at night", () => {
    const base = {
        mood: "normal" as const,
        loggedToday: true,
        bothFedToday: false,
        minutes: 23 * 60,
        checkinMinutes: 18 * 60,
    };

    it("asks to log when not logged, else wishes sweet dreams", () => {
        expect(pickGreeting({ ...base, loggedToday: false }).text).toBe(
            "Log today?",
        );
        expect(pickGreeting(base).text).toBe("Sweet dreams 💤");
        expect(pickGreeting({ ...base, minutes: 2 * 60 }).text).toBe(
            "Sweet dreams 💤",
        );
    });

    it("never produces an inbox line", () => {
        for (const minutes of [0, 6 * 60, 12 * 60, 19 * 60, 23 * 60]) {
            expect(pickGreeting({ ...base, minutes }).text).not.toMatch(
                /to sort/,
            );
        }
    });
});

describe("timeOfDayGreeting", () => {
    it.each([
        [0, "Night"],
        [4 * 60 + 59, "Night"],
        [5 * 60, "Morning"],
        [11 * 60 + 59, "Morning"],
        [12 * 60, "Afternoon"],
        [17 * 60 + 59, "Afternoon"],
        [18 * 60, "Evening"],
        [21 * 60 + 59, "Evening"],
        [22 * 60, "Night"],
        [23 * 60 + 59, "Night"],
    ])("minute %i is %s", (minutes, band) => {
        expect(timeOfDayGreeting(minutes)).toBe(band);
    });
});

describe("timeBandKey", () => {
    it("lowercases the band at the boundaries", () => {
        expect(timeBandKey(4 * 60 + 59)).toBe("night");
        expect(timeBandKey(5 * 60)).toBe("morning");
        expect(timeBandKey(12 * 60)).toBe("afternoon");
        expect(timeBandKey(18 * 60)).toBe("evening");
        expect(timeBandKey(22 * 60)).toBe("night");
    });
});
