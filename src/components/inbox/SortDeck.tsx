/**
 * The Sort Spend card stack: the top card follows the finger and tilts, the
 * next one grows behind it, and SAVE / DISCARD stamps show what letting go
 * will do. The round buttons, the keyboard and the swipe all go through the
 * same `attempt`, so a card that can't be saved always says why.
 *
 * Everything per-frame is painted through refs. The throw ends on a timer
 * rather than an animation frame, so a card is never lost in a background tab.
 */

import {
    useCallback,
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useRef,
    type ReactNode,
    type Ref,
} from "react";
import { flushSync } from "react-dom";
import { Check, SlidersHorizontal, Tag, Undo2, X } from "lucide-react";
import { feedback } from "../../lib/delight/feedback";
import { haptics } from "../../lib/haptics";
import {
    SWIPE_COMMIT_PX,
    type SwipeDirection,
} from "../../lib/inbox/swipeDecision";
import { prefersReducedMotion } from "../../lib/motion";
import { useSwipe } from "./useSwipe";

export type SortVia = "swipe" | "button";

export interface DeckCard {
    /** Changes when an item gets a new face (a duplicate becoming a purchase). */
    key: string;
    itemId: string;
    content: ReactNode;
    /** Announced as the card's name. */
    label: string;
}

export interface SortDeckHandle {
    /** Saves (right) or discards (left) the top card, or asks for what's missing. */
    attempt: (direction: SwipeDirection, via: SortVia) => void;
}

export interface SortDeckProps {
    ref?: Ref<SortDeckHandle>;
    top: DeckCard;
    next?: DeckCard;
    /** Something required is missing: a right swipe asks for it. */
    blocked: boolean;
    saveStamp: string;
    discardStamp: string;
    saveLabel: string;
    discardLabel: string;
    /** Slides the card back in after an undo or a failed save. */
    enter: { id: string; from: SwipeDirection; nonce: number } | null;
    canUndo: boolean;
    /** Off for a duplicate face-off, which has no form. */
    canEdit: boolean;
    onUndo: () => void;
    onEdit: () => void;
    onBlocked: (id: string) => void;
    onCommit: (id: string, direction: SwipeDirection, via: SortVia) => void;
}

const REST_SCALE = 0.93;
const TILT_DIVISOR = 19;
const THROW_PX = 470;
const RETURN_PX = 420;
/** Under reduced motion nothing flies, so a PAID stamp gets a moment to show. */
const STAMP_MS = 200;

const clamp = (v: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, v));

const ROUND_BUTTON =
    "flex shrink-0 items-center justify-center rounded-full border border-(--border-slab) shadow-dock cursor-pointer transition-press active:scale-[0.94] disabled:pointer-events-none disabled:border-(--border-subtle) disabled:text-(--border-subtle) disabled:shadow-none";

const STAMP =
    "pointer-events-none absolute top-20 z-20 rounded-xl border-4 bg-(--bg-card) px-3 py-1.5 font-display text-3xl leading-none font-extrabold tracking-wide whitespace-nowrap opacity-0";

export function SortDeck({
    ref,
    top,
    next,
    blocked,
    saveStamp,
    discardStamp,
    saveLabel,
    discardLabel,
    enter,
    canUndo,
    canEdit,
    onUndo,
    onEdit,
    onBlocked,
    onCommit,
}: SortDeckProps) {
    const topRef = useRef<HTMLDivElement>(null);
    const nextRef = useRef<HTMLDivElement>(null);
    const saveStampRef = useRef<HTMLDivElement>(null);
    const discardStampRef = useRef<HTMLDivElement>(null);
    const saveButtonRef = useRef<HTMLSpanElement>(null);
    const discardButtonRef = useRef<HTMLSpanElement>(null);
    const motion = useRef({
        x: 0,
        y: 0,
        grip: 1 as 1 | -1,
        armed: false,
        busy: false,
        frame: 0,
        timer: undefined as ReturnType<typeof setTimeout> | undefined,
    });
    const latest = useRef({ id: top.itemId, blocked, onBlocked, onCommit });
    useLayoutEffect(() => {
        latest.current = { id: top.itemId, blocked, onBlocked, onCommit };
    });

    const paint = useCallback((x: number, y: number) => {
        const s = motion.current;
        s.x = x;
        s.y = y;
        const reduced = prefersReducedMotion();
        const progress = clamp(Math.abs(x) / SWIPE_COMMIT_PX, 0, 1);
        const right = x > 0;
        if (topRef.current) {
            const tilt = reduced ? 0 : (x / TILT_DIVISOR) * s.grip;
            topRef.current.style.transform =
                x || y ? `translate3d(${x}px,${y}px,0) rotate(${tilt}deg)` : "";
        }
        if (nextRef.current) {
            const scale = REST_SCALE + (1 - REST_SCALE) * progress;
            nextRef.current.style.transform = reduced ? "" : `scale(${scale})`;
        }
        const stamp = (el: HTMLElement | null, shown: boolean) => {
            if (!el) return;
            el.style.opacity = shown
                ? String(clamp((Math.abs(x) - 14) / 60, 0, 1))
                : "0";
        };
        stamp(saveStampRef.current, right);
        stamp(discardStampRef.current, x < 0);
        const grow = (el: HTMLElement | null, towards: boolean) => {
            if (!el) return;
            el.style.transform =
                x && !reduced
                    ? `scale(${1 + (towards ? 0.2 : -0.2) * progress})`
                    : "";
        };
        grow(saveButtonRef.current, right);
        grow(discardButtonRef.current, !right);
        const armed = progress >= 1;
        if (armed !== s.armed) {
            s.armed = armed;
            if (armed && !s.busy) haptics.tick();
        }
    }, []);

    const spring = useCallback(
        (x0: number, y0: number, vx0: number, vy0: number) => {
            const s = motion.current;
            cancelAnimationFrame(s.frame);
            if (prefersReducedMotion()) {
                paint(0, 0);
                return;
            }
            let [x, y, vx, vy] = [x0, y0, vx0, vy0];
            let last = performance.now();
            const step = (now: number) => {
                const dt = clamp((now - last) / 1000, 0, 0.032) / 4;
                last = now;
                for (let i = 0; i < 4; i++) {
                    vx += (-380 * x - 27 * vx) * dt;
                    vy += (-380 * y - 27 * vy) * dt;
                    x += vx * dt;
                    y += vy * dt;
                }
                const still =
                    Math.abs(x) + Math.abs(y) < 0.4 &&
                    Math.abs(vx) + Math.abs(vy) < 8;
                if (still) {
                    paint(0, 0);
                    return;
                }
                paint(x, y);
                s.frame = requestAnimationFrame(step);
            };
            paint(x, y);
            s.frame = requestAnimationFrame(step);
        },
        [paint],
    );

    const fly = useCallback(
        (direction: SwipeDirection, via: SortVia, vx = 0, vy = 0) => {
            const s = motion.current;
            const { id } = latest.current;
            s.busy = true;
            haptics.lightTap();
            cancelAnimationFrame(s.frame);
            // Lands the PAID stamp on a recurring item's ticket
            topRef.current?.setAttribute("data-leaving", direction);
            const commit = () => {
                s.busy = false;
                latest.current.onCommit(id, direction, via);
            };
            if (prefersReducedMotion()) {
                const hasStamp =
                    direction === "right" &&
                    topRef.current?.querySelector('[data-testid="paid-stamp"]');
                if (hasStamp) s.timer = setTimeout(commit, STAMP_MS);
                else commit();
                return;
            }
            const ms = Math.abs(vx) > 1 ? 200 : 270;
            const start = performance.now();
            const [x0, y0] = [s.x, s.y];
            const x1 = direction === "right" ? THROW_PX : -THROW_PX;
            const y1 = y0 + clamp(vy * 160, -140, 140) + (vx ? 0 : 18);
            if (!vx) s.grip = 1;
            const step = (now: number) => {
                const p = clamp((now - start) / ms, 0, 1);
                const eased = vx ? p : p * p * (3 - 2 * p);
                paint(x0 + (x1 - x0) * eased, y0 + (y1 - y0) * eased);
                if (p < 1) s.frame = requestAnimationFrame(step);
            };
            s.frame = requestAnimationFrame(step);
            s.timer = setTimeout(() => {
                cancelAnimationFrame(s.frame);
                commit();
            }, ms);
        },
        [paint],
    );

    const ask = useCallback(() => {
        feedback.routine("error");
        latest.current.onBlocked(latest.current.id);
    }, []);

    /** Keeps what is being typed on the card: a swipe never blurs a field. */
    const finishTyping = useCallback(() => {
        const el = document.activeElement;
        if (
            el instanceof HTMLElement &&
            topRef.current?.contains(el) &&
            el.matches("input, textarea")
        )
            flushSync(() => el.blur());
    }, []);

    const attempt = useCallback(
        (direction: SwipeDirection, via: SortVia) => {
            if (motion.current.busy) return;
            finishTyping();
            if (direction === "right" && latest.current.blocked) ask();
            else fly(direction, via);
        },
        [ask, fly, finishTyping],
    );
    useImperativeHandle(ref, () => ({ attempt }), [attempt]);

    // A different card is on top: it starts at rest, or slides back in
    const enterNonce = enter?.id === top.itemId ? enter.nonce : 0;
    const enterFrom = enter?.from;
    const seenNonce = useRef(0);
    useLayoutEffect(() => {
        const s = motion.current;
        cancelAnimationFrame(s.frame);
        topRef.current?.removeAttribute("data-leaving");
        s.armed = false;
        s.grip = 1;
        if (enterNonce && enterNonce !== seenNonce.current) {
            seenNonce.current = enterNonce;
            spring(enterFrom === "left" ? -RETURN_PX : RETURN_PX, 0, 0, 0);
        } else {
            paint(0, 0);
        }
    }, [top.key, enterNonce, enterFrom, paint, spring]);
    // The card behind changes more often than the top one
    useLayoutEffect(() => {
        if (!motion.current.busy) paint(motion.current.x, motion.current.y);
    }, [next?.key, paint]);

    useEffect(() => {
        const s = motion.current;
        return () => {
            cancelAnimationFrame(s.frame);
            clearTimeout(s.timer);
        };
    }, []);

    const swipe = useSwipe({
        enabled: true,
        axis: "free",
        canStart: () => !motion.current.busy,
        resetKey: top.key,
        onStart: finishTyping,
        getOffset: () => ({ x: motion.current.x, y: motion.current.y }),
        onGrab: () => {
            if (!motion.current.busy)
                cancelAnimationFrame(motion.current.frame);
        },
        onDrag: (x, y, grip) => {
            if (motion.current.busy) return;
            motion.current.grip = grip;
            paint(x, y);
        },
        onRelease: ({ direction, x, y, vx, vy }) => {
            if (motion.current.busy) return;
            if (direction === "right" && latest.current.blocked) {
                spring(x, y, vx * 400, 0);
                ask();
            } else if (direction) {
                fly(direction, "swipe", vx, vy);
            } else {
                spring(x, y, vx * 1000, vy * 1000);
            }
        },
    });

    const cards = next ? [next, top] : [top];
    return (
        <div className="flex min-h-0 flex-1 flex-col" data-drag-ignore="true">
            <div className="relative min-h-0 flex-1">
                {cards.map((card) => {
                    const isTop = card.key === top.key;
                    return (
                        <div
                            key={card.key}
                            ref={isTop ? topRef : nextRef}
                            data-testid={isTop ? "inbox-card" : undefined}
                            role="group"
                            aria-label={card.label}
                            inert={!isTop}
                            {...(isTop ? swipe : {})}
                            className={`group/deck absolute inset-0 origin-[50%_60%] touch-none select-none will-change-transform ${
                                isTop
                                    ? "z-10 cursor-grab active:cursor-grabbing"
                                    : "pointer-events-none"
                            }`}
                        >
                            {card.content}
                            {isTop && (
                                <>
                                    <div
                                        ref={saveStampRef}
                                        aria-hidden="true"
                                        className={`${STAMP} left-4 -rotate-14 ${
                                            blocked
                                                ? "text-(--tone-near-text)"
                                                : "text-(--tone-ok-text)"
                                        }`}
                                    >
                                        {saveStamp}
                                    </div>
                                    <div
                                        ref={discardStampRef}
                                        aria-hidden="true"
                                        className={`${STAMP} right-4 rotate-14 text-(--tone-over-text)`}
                                    >
                                        {discardStamp}
                                    </div>
                                </>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="relative z-20 -mt-7 flex shrink-0 items-center justify-center gap-3.5 pb-1">
                <button
                    type="button"
                    aria-label="Undo last"
                    disabled={!canUndo}
                    onClick={onUndo}
                    className={`${ROUND_BUTTON} h-12 w-12 bg-(--bg-card) text-(--text-ink)`}
                >
                    <Undo2 className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <span ref={discardButtonRef}>
                    <button
                        type="button"
                        aria-label={discardLabel}
                        onClick={() => attempt("left", "button")}
                        className={`${ROUND_BUTTON} h-16 w-16 bg-(--bg-card) text-(--tone-over-text)`}
                    >
                        <X className="h-8 w-8" strokeWidth={3.5} />
                    </button>
                </span>
                <span ref={saveButtonRef}>
                    <button
                        type="button"
                        aria-label={saveLabel}
                        onClick={() => attempt("right", "button")}
                        className={`${ROUND_BUTTON} h-16 w-16 text-(--text-on-pastel) ${
                            blocked
                                ? "bg-(--pastel-butter)"
                                : "bg-(--pastel-mint)"
                        }`}
                    >
                        {blocked ? (
                            <Tag className="h-7 w-7" strokeWidth={3} />
                        ) : (
                            <Check className="h-8 w-8" strokeWidth={3.5} />
                        )}
                    </button>
                </span>
                <button
                    type="button"
                    aria-label="Edit all"
                    disabled={!canEdit}
                    onClick={onEdit}
                    className={`${ROUND_BUTTON} h-12 w-12 bg-(--bg-card) text-(--text-ink)`}
                >
                    <SlidersHorizontal className="h-5 w-5" strokeWidth={2.5} />
                </button>
            </div>
        </div>
    );
}

export default SortDeck;
