/**
 * Budget shares move in 5% steps: the slider and − / + snap to them, and an
 * exact amount can still be typed in between.
 */

import { formatAllocationPercent } from "./financialFormulas";

export const SHARE_STEP = 5;
/** The slider's right-hand end. Bigger shares are typed or stepped to. */
export const SHARE_SLIDER_MAX = 60;

/** Stops 14.9999999 counting as below 15. */
const EPSILON = 1e-6;

export function snapShare(percent: number): number {
    return Math.max(0, Math.round(percent / SHARE_STEP) * SHARE_STEP);
}

/** The next 5% in that direction, between 0 and `max` (17 goes to 20 or 15). */
export function stepShare(
    percent: number,
    direction: 1 | -1,
    max = 100,
): number {
    const steps = percent / SHARE_STEP;
    if (direction === 1) {
        const next = (Math.floor(steps + EPSILON) + 1) * SHARE_STEP;
        return Math.min(next, Math.max(max, percent));
    }
    return Math.max(0, (Math.ceil(steps - EPSILON) - 1) * SHARE_STEP);
}

/** "15%", "17.33%". */
export function formatShare(percent: number): string {
    return `${formatAllocationPercent(percent)}%`;
}
