/**
 * Bubby art palette and per-body face placement. Drawings follow the app icon:
 * no black outlines, a white sticker edge round the whole shape, and details in
 * a darker tone of their own colour (`shade`). INK is for eyes and text only.
 */

import type { BubbyBody } from "./body";

export const INK = "#241b20";
/** The white sticker edge round a whole drawing. */
export const EDGE = "#ffffff";
export const FEATHER = "#2b333c";
export const BEAK = "#f59e42";
export const BLUSH = "#f7a8c9";
export const COIN = "#f6c344";
export const PINK = "#f472b6";
export const TEAR = "#7cc4f2";
export const SIGN = "#fbf3e0";
export const EGG_SHELL = "#fbe9dd";
export const EGG_LINE = "#e6bda5";
export const EGG_CRACK = "#a07f6f";

/** A darker tone of a colour, for details drawn on top of it. */
export function shade(color: string, keep = 76): string {
    return `color-mix(in srgb, ${color} ${keep}%, ${INK})`;
}

/** Face origin (centre between the eyes) for each body shape. */
export const FACE_ANCHOR: Record<BubbyBody, string> = {
    regular: "translate(256 274)",
    chubby: "translate(256 286)",
    lean: "translate(256 264) scale(0.9)",
    buff: "translate(256 276)",
};

/** Scarf colours telling partners' penguins apart, by roster order. The same
    in both themes, and strong enough to show on the white belly. */
export const SCARF_COLORS = ["#c5a8f5", "#f2cb63", "#f19cd2", "#7fb5ad"] as const;

export function scarfFor(rosterIndex: number): string {
    const i = Math.max(0, rosterIndex);
    return SCARF_COLORS[i % SCARF_COLORS.length];
}

/** Scarf placement per body: neck line y and half-width. */
export const SCARF_ANCHOR: Record<BubbyBody, { y: number; half: number }> = {
    regular: { y: 348, half: 122 },
    chubby: { y: 362, half: 140 },
    lean: { y: 334, half: 98 },
    buff: { y: 350, half: 122 },
};
