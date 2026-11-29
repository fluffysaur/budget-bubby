/**
 * The snack collection in the Bubby sheet. Tap a snack to see when and
 * what it was earned for, and "Feed Bubby" to watch your own penguin eat
 * it: the snack hops into the penguin marked `data-snack-target`, then a
 * munch, chomp and light haptic. It's just for fun: snacks stay in the
 * collection and never touch the belly meter.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m, useReducedMotion } from "motion/react";
import { Button } from "../ui/Button";
import { TooltipPopover } from "../ui/TooltipPopover";
import { feedback } from "../../lib/delight/feedback";
import { snackDetails } from "../../lib/bubby/snacks";
import type { SnackEntry } from "../../lib/bubby/storage";
import { SnackArt } from "./SnackArt";

/** Snack art size in the hop overlay (px). */
const HOP_SIZE = 32;
const HOP_SECONDS = 0.55;
const CRUMB_SECONDS = 0.45;
/** Crumb burst offsets (px) around the penguin's beak. */
const CRUMBS = [
    { x: -18, y: -10 },
    { x: 16, y: -14 },
    { x: -10, y: 14 },
    { x: 20, y: 10 },
    { x: 0, y: -20 },
];

interface Point {
    x: number;
    y: number;
}

interface Hop {
    key: number;
    snackId: string;
    from: Point;
    to: Point;
}

function centerOf(el: Element): Point {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Where the snack lands: a little above the penguin's middle (its beak). */
function beakOf(el: Element): Point {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.42 };
}

function HopOverlay({ hop, onLanded }: { hop: Hop; onLanded: () => void }) {
    const [landed, setLanded] = useState(false);
    const peakY = Math.min(hop.from.y, hop.to.y) - 60;
    const half = HOP_SIZE / 2;
    return createPortal(
        <div
            aria-hidden="true"
            data-testid="snack-hop"
            className="pointer-events-none fixed inset-0 z-9999"
        >
            {!landed && (
                <m.div
                    className="absolute left-0 top-0"
                    initial={{
                        x: hop.from.x - half,
                        y: hop.from.y - half,
                        scale: 1,
                        opacity: 1,
                    }}
                    animate={{
                        x: [
                            hop.from.x - half,
                            (hop.from.x + hop.to.x) / 2 - half,
                            hop.to.x - half,
                        ],
                        y: [hop.from.y - half, peakY - half, hop.to.y - half],
                        scale: [1, 1.15, 0.5],
                        opacity: [1, 1, 0.9],
                    }}
                    transition={{ duration: HOP_SECONDS, ease: "easeInOut" }}
                    onAnimationComplete={() => {
                        setLanded(true);
                        onLanded();
                    }}
                >
                    <SnackArt id={hop.snackId} className="h-8 w-8" />
                </m.div>
            )}
            {landed &&
                CRUMBS.map((c, i) => (
                    <m.span
                        key={i}
                        className="absolute left-0 top-0 h-1.5 w-1.5 rounded-full bg-(--accent-butter)"
                        initial={{ x: hop.to.x, y: hop.to.y, opacity: 1 }}
                        animate={{
                            x: hop.to.x + c.x,
                            y: hop.to.y + c.y,
                            opacity: 0,
                        }}
                        transition={{ duration: CRUMB_SECONDS, ease: "easeOut" }}
                    />
                ))}
        </div>,
        document.body,
    );
}

function SnackChip({
    snack,
    canFeed,
    onFeed,
}: {
    snack: SnackEntry;
    canFeed: boolean;
    onFeed: (snack: SnackEntry, from: Element | null) => void;
}) {
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const { label, when, reasons } = snackDetails(snack);
    return (
        <li aria-label={label} className="flex">
            <TooltipPopover
                title={label}
                ariaLabel={`${label}, details`}
                align="left"
                triggerOnHover={false}
                renderTrigger={(props, isOpen) => (
                    <button
                        type="button"
                        aria-expanded={isOpen}
                        {...props}
                        ref={triggerRef}
                        className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 border-(--border-ink) cursor-pointer active:translate-x-0.5 active:translate-y-0.5 transition-press ${
                            isOpen
                                ? "bg-(--pastel-butter)"
                                : "bg-(--pastel-butter-light)"
                        }`}
                    >
                        <SnackArt id={snack.id} />
                    </button>
                )}
            >
                {(close) => (
                    <div className="space-y-3 text-left">
                        <div className="space-y-1">
                            <p className="text-xs font-bold text-(--text-ink)">
                                {when}
                            </p>
                            <ul className="space-y-0.5">
                                {reasons.map((r) => (
                                    <li
                                        key={r}
                                        className="flex items-start gap-1.5"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="shrink-0"
                                        >
                                            ✓
                                        </span>
                                        <span className="min-w-0">{r}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className="space-y-1">
                            <Button
                                variant="butter"
                                size="md"
                                className="min-h-11 w-full"
                                disabled={!canFeed}
                                onClick={() => {
                                    onFeed(snack, triggerRef.current);
                                    close();
                                }}
                            >
                                Feed Bubby
                            </Button>
                            <p className="text-center text-2xs font-medium text-(--text-faint)">
                                {canFeed
                                    ? "Just a treat, won't fill the belly."
                                    : "Hatch your Bubby first."}
                            </p>
                        </div>
                    </div>
                )}
            </TooltipPopover>
        </li>
    );
}

export function SnackShelf({
    snacks,
    meId,
    canFeed,
}: {
    snacks: readonly SnackEntry[];
    meId: string | undefined;
    /** False while your own Bubby is still an egg. */
    canFeed: boolean;
}) {
    const reduceMotion = useReducedMotion();
    const [hop, setHop] = useState<Hop | null>(null);
    const hopKeyRef = useRef(0);
    const clearTimerRef = useRef<number | undefined>(undefined);

    useEffect(
        () => () => {
            window.clearTimeout(clearTimerRef.current);
        },
        [],
    );

    const munch = useCallback(() => {
        feedback.routine("snack", meId);
    }, [meId]);

    const handleFeed = useCallback(
        (snack: SnackEntry, from: Element | null) => {
            const target = document.querySelector("[data-snack-target]");
            if (reduceMotion || !from || !target) {
                munch();
                return;
            }
            hopKeyRef.current += 1;
            window.clearTimeout(clearTimerRef.current);
            setHop({
                key: hopKeyRef.current,
                snackId: snack.id,
                from: centerOf(from),
                to: beakOf(target),
            });
        },
        [munch, reduceMotion],
    );

    const handleLanded = useCallback(() => {
        munch();
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = window.setTimeout(
            () => setHop(null),
            CRUMB_SECONDS * 1000,
        );
    }, [munch]);

    return (
        <>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {snacks.map((s) => (
                    <SnackChip
                        key={s.week}
                        snack={s}
                        canFeed={canFeed}
                        onFeed={handleFeed}
                    />
                ))}
            </ul>
            {hop && (
                <HopOverlay key={hop.key} hop={hop} onLanded={handleLanded} />
            )}
        </>
    );
}

export default SnackShelf;
