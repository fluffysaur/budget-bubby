/**
 * Weekly snack treats. One per completed week, picked in a fixed rotation
 * from the week so both devices agree on which snack a week earned, plus
 * the details shown when a snack in the collection is tapped.
 */

import { formatDisplayDate } from "../dateUtils";
import { daysBetween } from "./dates";
import type { SnackEntry } from "./storage";

export type SnackId =
    "fish" | "popsicle" | "cake" | "kaya-toast" | "curry-puff" | "dumpling";

export const SNACKS: readonly { id: SnackId; label: string }[] = [
    { id: "fish", label: "Fish" },
    { id: "popsicle", label: "Popsicle" },
    { id: "cake", label: "Cake Slice" },
    { id: "kaya-toast", label: "Kaya Toast" },
    { id: "curry-puff", label: "Curry Puff" },
    { id: "dumpling", label: "Dumpling" },
];

const EPOCH_MONDAY = "2026-01-05";

export function snackForWeek(monday: string): SnackId {
    const weeks = Math.floor(daysBetween(EPOCH_MONDAY, monday) / 7);
    const idx = ((weeks % SNACKS.length) + SNACKS.length) % SNACKS.length;
    return SNACKS[idx].id;
}

export function snackLabel(id: string): string {
    return SNACKS.find((s) => s.id === id)?.label ?? "Snack";
}

/** Past-tense labels for the quests that can earn a snack. */
const QUEST_DONE_LABELS: Record<string, string> = {
    balances: "Updated balances",
    recap: "Read the weekly recap",
};

export interface SnackDetails {
    label: string;
    /** e.g. "Earned 4 Nov 2026" or, for older snacks, "Week of 2 Nov 2026". */
    when: string;
    /** What earned it, one line per quest (or a single summary line). */
    reasons: string[];
}

/** What a collected snack was earned for, and when. */
export function snackDetails(entry: SnackEntry): SnackDetails {
    const label = snackLabel(entry.id);
    const onboarding = entry.week === "onboarding";
    const when = entry.earnedAt
        ? `Earned ${formatDisplayDate(entry.earnedAt)}`
        : onboarding
          ? "Welcome gift"
          : `Week of ${formatDisplayDate(entry.week)}`;
    if (onboarding) return { label, when, reasons: ["Hatched Bubby"] };
    const reasons = (entry.quests ?? [])
        .map((id) => QUEST_DONE_LABELS[id])
        .filter((r): r is string => Boolean(r));
    return {
        label,
        when,
        reasons: reasons.length > 0 ? reasons : ["Weekly quests done"],
    };
}
