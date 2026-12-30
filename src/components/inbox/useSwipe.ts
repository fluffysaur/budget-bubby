/**
 * Pointer handling for a horizontal swipe, shared by the Sort Spend card and
 * the list rows. Painting is left to the caller, through refs, so no React
 * state changes per frame.
 *
 * A drag can start anywhere, buttons included: a press only becomes a drag
 * after 8px, and the click that follows a drag is swallowed. Text fields keep
 * their own gestures.
 */

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import {
    SWIPE_START_PX,
    decideSwipe,
    releaseVelocity,
    trackPoint,
    type SwipeDirection,
    type SwipePoint,
} from "../../lib/inbox/swipeDecision";

// TEMP #470 diagnostics
const dbg = (what: string, e?: React.PointerEvent<HTMLElement>, x?: unknown) =>
    (window as unknown as { __swipeLog?: unknown[] }).__swipeLog?.push(
        `${Math.round(performance.now())} HOOK ${what} ${e ? `x=${e.clientX} b=${e.buttons} id=${e.pointerId} pt=${e.pointerType} ts=${Math.round(e.timeStamp)} cap=${e.currentTarget.hasPointerCapture?.(e.pointerId)}` : ""} ${x === undefined ? "" : JSON.stringify(x)}`,
    );

/** The click after a drag arrives within this. */
const CLICK_AFTER_DRAG_MS = 60;

export interface SwipeRelease {
    /** Null springs back. */
    direction: SwipeDirection | null;
    x: number;
    y: number;
    /** px per ms */
    vx: number;
    vy: number;
}

export interface UseSwipeOptions {
    enabled: boolean;
    /** False while the element is on its way out: a press then does nothing. */
    canStart?: () => boolean;
    /** A press belongs to one element: a new key forgets it. */
    resetKey?: string;
    /** `x` leaves vertical drags to scrolling; `free` follows the finger. */
    axis: "x" | "free";
    /** Where the element is now, so a moving card can be caught mid-air. */
    getOffset?: () => { x: number; y: number };
    onGrab?: () => void;
    /** The press became a drag. */
    onStart?: () => void;
    /** `grip` is 1 when held by the top, -1 by the bottom: it tilts the other way. */
    onDrag: (x: number, y: number, grip: 1 | -1) => void;
    onRelease: (release: SwipeRelease) => void;
}

interface DragState {
    pointerId: number;
    /** Pointer position minus the element's offset at the start. */
    baseX: number;
    baseY: number;
    startX: number;
    startY: number;
    points: SwipePoint[];
    dragging: boolean;
    grip: 1 | -1;
}

export function useSwipe(options: UseSwipeOptions) {
    const optionsRef = useRef(options);
    useEffect(() => {
        optionsRef.current = options;
    });
    const drag = useRef<DragState | null>(null);
    const lastDragEnd = useRef(-Infinity);
    const { resetKey } = options;
    useLayoutEffect(() => {
        dbg("reset", undefined, { resetKey, had: drag.current !== null });
        drag.current = null;
    }, [resetKey]);

    const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
        const { enabled, canStart, getOffset, onGrab } = optionsRef.current;
        dbg("down", e, {
            enabled,
            button: e.button,
            primary: e.isPrimary,
            can: canStart?.(),
            had: drag.current !== null,
        });
        if (!enabled || e.button !== 0) return;
        // A second finger doesn't take over. A new first press does: the last
        // one was let go outside, where its release isn't seen.
        if (drag.current && e.isPrimary === false) return;
        drag.current = null;
        if (canStart && !canStart()) return;
        if (
            (e.target as HTMLElement).closest(
                'input, textarea, select, [role="slider"]',
            )
        )
            return;
        onGrab?.();
        const offset = getOffset?.() ?? { x: 0, y: 0 };
        const rect = e.currentTarget.getBoundingClientRect();
        drag.current = {
            pointerId: e.pointerId,
            baseX: e.clientX - offset.x,
            baseY: e.clientY - offset.y,
            startX: e.clientX,
            startY: e.clientY,
            points: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
            dragging: false,
            grip: e.clientY <= rect.top + rect.height * 0.6 ? 1 : -1,
        };
    }, []);

    const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
        const state = drag.current;
        dbg("move", e, {
            state: state && { id: state.pointerId, dragging: state.dragging },
        });
        if (!state || state.pointerId !== e.pointerId) return;
        const { axis, onStart, onDrag, onRelease } = optionsRef.current;
        if (e.pointerType === "mouse" && e.buttons === 0) {
            // WebKit sends a move of its own when the page changes under a
            // still mouse, with no buttons even while one is held
            const last = state.points[state.points.length - 1];
            if (e.clientX === last.x && e.clientY === last.y) return;
            // Let go where the release wasn't seen: back to rest
            dbg("NOBUTTON-RELEASE", e, last);
            drag.current = null;
            if (state.dragging)
                onRelease({
                    direction: null,
                    x: last.x - state.baseX,
                    y: axis === "free" ? (last.y - state.baseY) * 0.8 : 0,
                    vx: 0,
                    vy: 0,
                });
            return;
        }
        if (!state.dragging) {
            const dx = e.clientX - state.startX;
            const dy = e.clientY - state.startY;
            if (Math.hypot(dx, dy) < SWIPE_START_PX) return;
            if (axis === "x" && Math.abs(dy) > Math.abs(dx)) {
                drag.current = null;
                return;
            }
            state.dragging = true;
            try {
                e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
                // The pointer is already gone, or capture isn't supported
            }
            onStart?.();
        }
        trackPoint(state.points, {
            t: e.timeStamp,
            x: e.clientX,
            y: e.clientY,
        });
        onDrag(
            e.clientX - state.baseX,
            axis === "free" ? (e.clientY - state.baseY) * 0.8 : 0,
            state.grip,
        );
    }, []);

    const finish = useCallback(
        (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
            const state = drag.current;
            dbg(cancelled ? "cancel" : "up", e, { had: state !== null });
            if (!state || state.pointerId !== e.pointerId) return;
            drag.current = null;
            const { axis, getOffset, onRelease } = optionsRef.current;
            if (!state.dragging) {
                // Caught mid-air and let go: carry on to rest
                const offset = getOffset?.();
                if (offset && (offset.x || offset.y))
                    onRelease({ direction: null, ...offset, vx: 0, vy: 0 });
                return;
            }
            lastDragEnd.current = e.timeStamp;
            // A cancelled pointer has no position of its own
            const last = state.points[state.points.length - 1];
            const end = cancelled
                ? last
                : { t: e.timeStamp, x: e.clientX, y: e.clientY };
            const { vx, vy } = releaseVelocity(state.points, end);
            const x = end.x - state.baseX;
            dbg("release", e, {
                x,
                vx,
                dir: decideSwipe(x, vx),
                pts: state.points,
                end,
            });
            onRelease({
                direction: cancelled ? null : decideSwipe(x, vx),
                x,
                y: axis === "free" ? (end.y - state.baseY) * 0.8 : 0,
                vx,
                vy: axis === "free" ? vy : 0,
            });
        },
        [],
    );

    const onPointerUp = useCallback(
        (e: React.PointerEvent<HTMLElement>) => finish(e, false),
        [finish],
    );
    const onPointerCancel = useCallback(
        (e: React.PointerEvent<HTMLElement>) => finish(e, true),
        [finish],
    );
    const onClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
        if (e.timeStamp - lastDragEnd.current > CLICK_AFTER_DRAG_MS) return;
        e.preventDefault();
        e.stopPropagation();
    }, []);

    return {
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerCancel,
        onClickCapture,
    };
}
