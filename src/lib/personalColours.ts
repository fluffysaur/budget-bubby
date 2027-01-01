/**
 * The six personal colours. Each person picks one for their Bubby (saved on
 * their household member, seen by both) and one App Theme for the phone they
 * hold (see lib/accent). Theme values live in index.css under `data-accent`.
 */

import type { HouseholdMember } from "../types/finance";

export const COLOUR_IDS = [
    "peony",
    "lilac",
    "honey",
    "ocean",
    "pine",
    "slate",
] as const;

export type ColourId = (typeof COLOUR_IDS)[number];

/**
 * App Themes with the bold look: deep buttons and a solid block on Home. Same
 * list as the `bold` variant in index.css.
 */
export const BOLD_THEMES: readonly ColourId[] = ["slate", "ocean", "pine"];

export function isBoldTheme(id: ColourId): boolean {
    return BOLD_THEMES.includes(id);
}

/** What a member can save: a colour, or no scarf at all. */
export type ProfileColour = ColourId | "none";

export const COLOUR_NAMES: Record<ColourId, string> = {
    peony: "Peony",
    lilac: "Lilac",
    honey: "Honey",
    ocean: "Ocean",
    pine: "Pine",
    slate: "Slate",
};

/** Scarf colours. The same in light and dark, and strong enough to show on the
    white belly. Bold themes keep a pale scarf beside their deep buttons. */
export const SCARF_COLOURS: Record<ColourId, string> = {
    peony: "#f19cd2",
    lilac: "#c5a8f5",
    honey: "#f2cb63",
    ocean: "#8fbdf2",
    pine: "#7fb5ad",
    slate: "#a9bacd",
};

/** Partners who haven't picked yet, by roster order. */
const DEFAULT_ORDER: readonly ColourId[] = ["lilac", "honey", "peony", "pine"];

export function isColourId(value: unknown): value is ColourId {
    return COLOUR_IDS.some((id) => id === value);
}

type ColouredMember = Pick<HouseholdMember, "id" | "profile_colour">;

/**
 * The colour a member shows: their own pick, or a default by roster order so
 * partners can be told apart. Someone on their own starts without a scarf.
 */
export function profileColourFor(
    member: ColouredMember | null | undefined,
    members: readonly ColouredMember[],
): ProfileColour {
    if (!member) return "none";
    const picked = member.profile_colour;
    if (picked === "none" || isColourId(picked)) return picked;
    const index = members.findIndex((m) => m.id === member.id);
    if (members.length < 2 || index < 0) return "none";
    return DEFAULT_ORDER[index % DEFAULT_ORDER.length];
}

/** The scarf colour for a saved choice; undefined means no scarf. */
export function scarfOf(colour: ProfileColour): string | undefined {
    return colour === "none" ? undefined : SCARF_COLOURS[colour];
}

export function scarfFor(
    member: ColouredMember | null | undefined,
    members: readonly ColouredMember[],
): string | undefined {
    return scarfOf(profileColourFor(member, members));
}
