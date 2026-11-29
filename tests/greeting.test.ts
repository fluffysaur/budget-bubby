import { describe, it, expect } from "vitest";
import { pickGreeting, timeOfDayGreeting } from "../src/lib/bubby/greeting";

describe("pickGreeting", () => {
    const base = {
        inboxPending: 0,
        mood: "normal" as const,
        loggedToday: true,
        bothFedToday: false,
        minutes: 16 * 60,
        checkinMinutes: 18 * 60,
    };

    it("picks lines in priority order", () => {
        expect(pickGreeting({ ...base, inboxPending: 3 }).text).toBe(
            "3 to sort",
        );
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

describe("timeOfDayGreeting", () => {
    it("splits the SGT day into morning, afternoon and evening", () => {
        expect(timeOfDayGreeting(0)).toBe("Morning");
        expect(timeOfDayGreeting(11 * 60 + 59)).toBe("Morning");
        expect(timeOfDayGreeting(12 * 60)).toBe("Afternoon");
        expect(timeOfDayGreeting(17 * 60 + 59)).toBe("Afternoon");
        expect(timeOfDayGreeting(18 * 60)).toBe("Evening");
    });
});
