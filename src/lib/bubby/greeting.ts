/**
 * App-open greeting copy: ≤4 words, picked from state.
 */

import type { BubbyMood } from "./body";

export const GREETING_COOLDOWN_MS = 4 * 60 * 60 * 1000;

export interface GreetingInputs {
    mood: BubbyMood;
    loggedToday: boolean;
    /** Both partners fed Bubby today. */
    bothFedToday: boolean;
    minutes: number;
    checkinMinutes: number;
}

export interface GreetingLine {
    text: string;
}

export type TimeBand = "Morning" | "Afternoon" | "Evening" | "Night";

const LUNCH_START = 11 * 60 + 30;
const LUNCH_END = 14 * 60;

/**
 * Headline band (SGT minutes since midnight): Morning 05:00-11:59, Afternoon
 * 12:00-17:59, Evening 18:00-21:59, Night 22:00-04:59.
 */
export function timeOfDayGreeting(minutes: number): TimeBand {
    if (minutes >= 22 * 60 || minutes < 5 * 60) return "Night";
    if (minutes < 12 * 60) return "Morning";
    if (minutes < 18 * 60) return "Afternoon";
    return "Evening";
}

export type BandKey = "morning" | "afternoon" | "evening" | "night";

/** Lowercase key for the Home band tint (matches `timeOfDayGreeting`). */
export function timeBandKey(minutes: number): BandKey {
    return timeOfDayGreeting(minutes).toLowerCase() as BandKey;
}

/** The Home sky as a background, for full screens and sheets outside Home. */
export const SKY_CLASS: Record<BandKey, string> = {
    morning: "bg-(image:--band-morning)",
    afternoon: "bg-(image:--band-afternoon)",
    evening: "bg-(image:--band-evening)",
    night: "bg-(image:--band-night)",
};

/** Bubby's nudge for the Home subline. Never the inbox line. */
export function pickGreeting(input: GreetingInputs): GreetingLine {
    if (timeOfDayGreeting(input.minutes) === "Night") {
        return {
            text: input.loggedToday ? "Sweet dreams 💤" : "Log today?",
        };
    }
    // Bubby looks hungry or lonely: a gentle nudge (never a mood word)
    if (input.mood === "rumbly") return { text: "Snack time? 🍤" };
    if (input.mood !== "normal") return { text: "Over here! 🐧" };
    if (!input.loggedToday && input.minutes >= input.checkinMinutes) {
        return { text: "Log today?" };
    }
    if (input.minutes < LUNCH_START) return { text: "Fresh start ☕" };
    if (input.minutes < LUNCH_END) return { text: "Makan time?" };
    if (input.bothFedToday) return { text: "Both fed ✓" };
    return { text: "Hi again!" };
}
