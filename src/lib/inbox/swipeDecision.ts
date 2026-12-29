/**
 * When a swipe counts. Shared by the Sort Spend card and the list rows so
 * both feel the same. Pure.
 */

export type SwipeDirection = "right" | "left";

/** Past this distance the card saves or discards on release. */
export const SWIPE_COMMIT_PX = 96;
/** Movement before a press becomes a drag, so taps on buttons still work. */
export const SWIPE_START_PX = 8;

const FLING_PX_PER_MS = 0.5;
const FLING_MIN_PX = 30;
/** Slower than this, the finger is resting rather than moving back. */
const STILL_PX_PER_MS = 0.08;
/** Points used for the release speed. */
const VELOCITY_POINTS = 6;

export interface SwipePoint {
    t: number;
    x: number;
    y: number;
}

/** Keeps the last few points, for the speed at release. */
export function trackPoint(points: SwipePoint[], point: SwipePoint): void {
    points.push(point);
    if (points.length > VELOCITY_POINTS) points.shift();
}

/** Speed in px/ms from the oldest kept point to the release. */
export function releaseVelocity(
    points: readonly SwipePoint[],
    end: SwipePoint,
): { vx: number; vy: number } {
    const start = points[0];
    if (!start) return { vx: 0, vy: 0 };
    const dt = Math.max(1, end.t - start.t);
    return { vx: (end.x - start.x) / dt, vy: (end.y - start.y) / dt };
}

/**
 * The direction a released swipe commits to, or null to spring back. Flicking
 * back toward the centre cancels, however far the card was dragged.
 */
export function decideSwipe(x: number, vx: number): SwipeDirection | null {
    const goingBack =
        Math.abs(vx) >= STILL_PX_PER_MS && Math.sign(vx) !== Math.sign(x);
    if (goingBack) return null;
    const far = Math.abs(x) > SWIPE_COMMIT_PX;
    const flung =
        Math.abs(vx) > FLING_PX_PER_MS && Math.abs(x) > FLING_MIN_PX;
    if (!far && !flung) return null;
    return x > 0 ? "right" : "left";
}
