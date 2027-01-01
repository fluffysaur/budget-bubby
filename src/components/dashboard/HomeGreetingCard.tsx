/**
 * HomeGreetingCard: the open band at the top of Home (runs up behind the app
 * header; its gradient follows the SGT time of day and fades into the page).
 * A quiet one-line greeting with your name, then whatever Home passes in: a `figure`
 * beside your own penguin (never the partner's) and `children` below it.
 * The speech bubble always opens the Bubby sheet: it counts the quests left, and
 * once they are done it shows Bubby's own line. Tapping the penguin pets it.
 * Before hatching it shows the egg.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { CloudShape } from "../ui/CloudShape";
import { TruncatedText } from "../ui/TruncatedText";
import { Skeleton } from "../ui/Skeleton";
import { Bubby } from "../bubby/Bubby";
import { BubbyEgg } from "../bubby/BubbyEgg";
import { useBubby } from "../../hooks/useBubby";
import { useHomeBubbyLine } from "../../hooks/useHomeBubbyLine";
import {
    HOME_BUBBY_LAYOUT_ID,
    useHomeBubbyDocked,
    useObserveHomeBand,
    useObserveHomePenguin,
} from "../../hooks/useHomeBubbyDock";
import { emitAppEvent } from "../../lib/appEvents";
import { useBubbyAway } from "../../lib/bubby/away";
import { useAccent } from "../../lib/accent";
import { feedback } from "../../lib/delight/feedback";
import { isBoldTheme } from "../../lib/personalColours";
import { readBubbyStore, updateBubbyStore } from "../../lib/bubby/storage";
import { GREETING_COOLDOWN_MS, timeBandKey } from "../../lib/bubby/greeting";

const openSheet = () => emitAppEvent("bubby:open-sheet", {});

const EMPTY_QUESTS: readonly { done: boolean }[] = [];

/** Tiny floating "zzz" on the penguin at night. Static under reduced motion. */
function NightZzz() {
    const reduce = useReducedMotion();
    return (
        <m.span
            aria-hidden="true"
            data-testid="home-greeting-zzz"
            className="pointer-events-none absolute right-0 top-3 text-2xs font-bold leading-none text-(--text-muted)"
            animate={
                reduce ? undefined : { y: [0, -3, 0], opacity: [0.5, 1, 0.5] }
            }
            transition={
                reduce
                    ? undefined
                    : { duration: 2.4, repeat: Infinity, ease: "easeInOut" }
            }
        >
            zzz
        </m.span>
    );
}

interface SpeechBubbleProps {
    hatched: boolean;
    quests: readonly { done: boolean }[];
    /** Bubby's own line, shown when no quests are left. */
    line: string | null;
}

const BUBBLE_CLASS =
    "relative max-w-36 rounded-2xl border border-(--border-slab) bg-(--bg-card) px-3 text-center text-xs font-semibold leading-snug text-(--text-ink) shadow-slab";

/**
 * "2 quests left!" or "Ready to hatch!", otherwise Bubby's own line, which
 * pops in when the last quest is done. All of them open the Bubby sheet: on
 * phones the header Bubby is hidden at the top of Home, so this is the way in.
 */
function SpeechBubble({ hatched, quests, line }: SpeechBubbleProps) {
    const reduce = useReducedMotion();
    const total = quests.length;
    const done = quests.filter((q) => q.done).length;
    const left = total - done;
    const allDone = total > 0 && left === 0;
    const prevAllDone = useRef<boolean | null>(null);
    const [popKey, setPopKey] = useState(0);

    useEffect(() => {
        if (total === 0) return;
        if (prevAllDone.current === false && allDone) {
            setPopKey((k) => k + 1);
        }
        prevAllDone.current = allDone;
    }, [allDone, total]);

    const tail = (
        <span
            aria-hidden="true"
            data-testid="home-greeting-tail"
            className="absolute -bottom-1 right-7 h-2.5 w-2.5 rotate-45 bg-(--bg-card)"
        />
    );

    const readyToHatch = allDone && !hatched;
    if (left > 0 || readyToHatch) {
        const label = readyToHatch
            ? "Ready to hatch!"
            : `${left} ${left === 1 ? "quest" : "quests"} left!`;
        return (
            <m.button
                type="button"
                data-testid="home-greeting-tasks"
                aria-label={`${label} ${done} of ${total} ${hatched ? "done today" : "starter quests done"}`}
                onClick={openSheet}
                whileTap={reduce ? undefined : { scale: 0.97 }}
                className={`${BUBBLE_CLASS} min-h-11 cursor-pointer whitespace-nowrap`}
            >
                {label}
                {tail}
            </m.button>
        );
    }
    if (!line) return null;
    return (
        <m.button
            type="button"
            key={popKey}
            data-testid="home-greeting-line"
            aria-label={`${line} Open Bubby quests`}
            onClick={openSheet}
            whileTap={reduce ? undefined : { scale: 0.97 }}
            initial={
                popKey > 0 && !reduce ? { scale: 0.8, opacity: 0.4 } : false
            }
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 16 }}
            className={`${BUBBLE_CLASS} flex min-h-11 min-w-20 cursor-pointer items-center justify-center gap-1 py-2`}
        >
            <span className="min-w-0">{line}</span>
            <ChevronRight
                aria-hidden="true"
                className="-mr-1 h-3.5 w-3.5 shrink-0 text-(--text-muted)"
            />
            {tail}
        </m.button>
    );
}

const STARS = [
    { cls: "right-24 top-3 text-xs" },
    { cls: "right-8 top-6 text-2xs" },
    { cls: "left-[55%] top-9 text-2xs" },
];

/** A few tiny static stars on the night band. Decorative. */
function NightStars() {
    return (
        <>
            {STARS.map((st, i) => (
                <span
                    key={i}
                    aria-hidden="true"
                    data-testid="home-greeting-star"
                    className={`pointer-events-none absolute leading-none text-(--band-star) bold:hidden ${st.cls}`}
                >
                    ✦
                </span>
            ))}
        </>
    );
}

/* Placed in the band's empty spots (around the greeting line, the right edge
   and beside "View Budget"), so none sits on text at 360px. */
const SPARKLES = [
    {
        cls: "left-[44%] top-[calc(var(--header-h)-0.5rem)] text-(--tone-near)",
        glyph: "✦",
        delay: "0s",
    },
    {
        cls: "right-[30%] top-[calc(var(--header-h)-0.75rem)] text-(--peony)",
        glyph: "•",
        delay: "1.1s",
    },
    {
        cls: "right-1 top-[calc(var(--header-h)+1.5rem)] text-(--tone-near)",
        glyph: "•",
        delay: "1.6s",
    },
    {
        cls: "left-[20%] bottom-7 text-(--peony)",
        glyph: "✦",
        delay: "0.6s",
    },
    { cls: "left-[50%] bottom-5 text-(--tone-ok)", glyph: "•", delay: "2s" },
];

const CLOUD_PUFF_MS = 240;
const HOLD_PAT_MS = 420;
const BURST_LIFETIME_MS = 850;

interface BurstParticle {
    id: number;
    glyph: string;
    colorClass: string;
    posClass: string;
    delay: string;
}

const TAP_PARTICLES: Omit<BurstParticle, "id">[] = [
    {
        glyph: "♥",
        colorClass: "text-(--peony)",
        posClass: "left-1 -top-1",
        delay: "0ms",
    },
    {
        glyph: "✦",
        colorClass: "text-(--tone-near)",
        posClass: "left-1/2 -translate-x-1/2 -top-3",
        delay: "60ms",
    },
    {
        glyph: "♪",
        colorClass: "text-(--pastel-lilac-dark)",
        posClass: "right-1 -top-1",
        delay: "120ms",
    },
];

const PAT_PARTICLES: Omit<BurstParticle, "id">[] = [
    {
        glyph: "♥",
        colorClass: "text-(--peony)",
        posClass: "left-1 -top-1",
        delay: "0ms",
    },
    {
        glyph: "♥",
        colorClass: "text-(--pastel-lilac-dark)",
        posClass: "left-1/2 -translate-x-1/2 -top-3",
        delay: "70ms",
    },
    {
        glyph: "♥",
        colorClass: "text-(--tone-near)",
        posClass: "right-1 -top-1",
        delay: "140ms",
    },
];

const SKY_CLOUDS = [
    {
        id: "left",
        posClass: "left-[8%] top-[calc(var(--header-h)-0.25rem)] h-8 w-20",
        delay: "0s",
    },
    {
        id: "right",
        posClass: "right-[14%] top-[calc(var(--header-h)+0.5rem)] h-7 w-16",
        delay: "-5s",
    },
] as const;

function SkyClouds() {
    const [puffedId, setPuffedId] = useState<string | null>(null);
    const puffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (puffTimerRef.current !== null) {
                clearTimeout(puffTimerRef.current);
            }
        };
    }, []);

    return (
        <>
            {SKY_CLOUDS.map((cloud) => {
                const isPuffed = puffedId === cloud.id;
                return (
                    <button
                        key={cloud.id}
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        data-testid="home-sky-cloud"
                        onClick={(e) => {
                            e.stopPropagation();
                            feedback.routine("cloud");
                            setPuffedId(cloud.id);
                            if (puffTimerRef.current !== null) {
                                clearTimeout(puffTimerRef.current);
                            }
                            puffTimerRef.current = setTimeout(() => {
                                setPuffedId((cur) =>
                                    cur === cloud.id ? null : cur,
                                );
                                puffTimerRef.current = null;
                            }, CLOUD_PUFF_MS);
                        }}
                        className={`animate-cloud-drift absolute cursor-pointer focus:outline-none bold:hidden ${cloud.posClass}`}
                        style={{ animationDelay: cloud.delay }}
                    >
                        <CloudShape
                            className={`h-full w-full transition-transform duration-150 ${
                                isPuffed ? "scale-110" : "scale-100"
                            }`}
                        />
                    </button>
                );
            })}
        </>
    );
}

/** A few twinkling sparkles by day. Decorative, behind the content. */
function Sparkles() {
    return (
        <>
            {SPARKLES.map(({ cls, glyph, delay }) => (
                <span
                    key={cls}
                    aria-hidden="true"
                    data-testid="home-greeting-sparkle"
                    className={`animate-hero-sparkle pointer-events-none absolute text-2xs leading-none opacity-60 bold:hidden ${cls}`}
                    style={{ animationDelay: delay }}
                >
                    {glyph}
                </span>
            ))}
        </>
    );
}

export interface HomeGreetingCardProps {
    /** Sits under the greeting, beside Bubby. */
    figure?: ReactNode;
    /** Sits full width under both. */
    children?: ReactNode;
    /** Comes last. In bold themes it overlaps the edge of the colour block. */
    notification?: ReactNode;
}

export function HomeGreetingCard({
    figure,
    children,
    notification,
}: HomeGreetingCardProps) {
    const {
        isReady,
        body,
        mood,
        reaction,
        sleepy,
        me,
        penguins,
        pet,
        hatched = true,
        isMemberLoading = false,
        fedToday,
        members,
        minutes,
        checkinMinutes,
        dailyQuests,
        onboardingQuests = [],
    } = useBubby();
    const memberIds = useMemo(() => members.map((x) => x.id), [members]);
    const { line, timeOfDay } = useHomeBubbyLine({
        isReady,
        mood,
        fedToday,
        meId: me?.id,
        memberIds,
        minutes,
        checkinMinutes,
    });
    const penguinSlotRef = useRef<HTMLDivElement>(null);
    useObserveHomePenguin(penguinSlotRef);
    const bandRef = useRef<HTMLElement>(null);
    const blockRef = useRef<HTMLDivElement>(null);
    // Bold themes: the header follows the block, which ends before the band
    useObserveHomeBand(isBoldTheme(useAccent()) ? blockRef : bandRef);
    const docked = useHomeBubbyDocked();
    const away = useBubbyAway();
    const myPenguin = penguins.find((p) => p.isMe);
    const name = me?.display_name ?? "";
    const night = timeOfDay === "Night";

    // Wave once on app-open, at most once per cooldown
    useEffect(() => {
        if (!isReady || !hatched) return;
        const last = readBubbyStore().lastGreetingAt ?? 0;
        if (Date.now() - last < GREETING_COOLDOWN_MS) return;
        updateBubbyStore({ lastGreetingAt: Date.now() });
        if (feedback.hadRecentMilestone(3000)) return;
        emitAppEvent("bubby:react", { kind: "wave", memberId: me?.id });
    }, [isReady, hatched, me?.id]);

    const doneCount = onboardingQuests.filter((q) => q.done).length;
    const quests = hatched ? (dailyQuests ?? EMPTY_QUESTS) : onboardingQuests;
    const greeting = `Good ${timeOfDay.toLowerCase()}`;
    const band = timeBandKey(minutes);
    const reduce = useReducedMotion();
    const [bursts, setBursts] = useState<BurstParticle[]>([]);
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdFiredRef = useRef(false);
    const burstIdRef = useRef(0);
    const burstTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(
        new Set(),
    );

    useEffect(() => {
        const timers = burstTimersRef.current;
        return () => {
            if (holdTimerRef.current !== null) {
                clearTimeout(holdTimerRef.current);
            }
            timers.forEach((t) => clearTimeout(t));
            timers.clear();
        };
    }, []);

    const spawnBurst = (kind: "tap" | "pat") => {
        if (reduce) return;
        const specs = kind === "pat" ? PAT_PARTICLES : TAP_PARTICLES;
        const created = specs.map((spec) => ({
            ...spec,
            id: ++burstIdRef.current,
        }));
        const ids = new Set(created.map((p) => p.id));
        setBursts((prev) => [...prev.slice(-3), ...created]);
        const timer = setTimeout(() => {
            setBursts((prev) => prev.filter((p) => !ids.has(p.id)));
            burstTimersRef.current.delete(timer);
        }, BURST_LIFETIME_MS);
        burstTimersRef.current.add(timer);
    };

    const clearHoldTimer = () => {
        if (holdTimerRef.current !== null) {
            clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
        }
    };

    return (
        <section
            aria-label="Greeting"
            data-testid="home-greeting-card"
            data-hatched={hatched ? "true" : "false"}
            data-band={band}
            ref={bandRef}
            className="relative -mx-4 -mt-[calc(var(--header-h)+1.5rem)] overflow-hidden rounded-b-[28px] bg-(image:--band-bg) px-4 pb-8 pt-[calc(var(--header-h)+1rem)] text-(--text-ink) bold:bg-none sm:-mx-6 sm:px-6"
        >
            <h1 className="sr-only">Home</h1>
            <SkyClouds />
            {night ? <NightStars /> : <Sparkles />}
            {/* Takes the height of the greeting and meter, so the block under
                them ends 2rem into the notification, or at the band's own
                rounded edge when there is none */}
            <div className="relative">
                <div
                    ref={blockRef}
                    aria-hidden="true"
                    data-testid="home-block"
                    className="absolute -inset-x-4 -top-[calc(var(--header-h)+1rem)] -bottom-12 rounded-b-[28px] bold:bg-(--home-block) sm:-inset-x-6"
                />
                <div className="relative mx-auto flex w-full max-w-5xl items-end gap-3">
                    <div className="on-home-block flex min-w-0 flex-1 flex-col gap-2">
                        <div
                            data-testid="home-greeting-text"
                            className="flex min-w-0 text-sm font-medium text-(--text-muted)"
                        >
                            {isMemberLoading ? (
                                <Skeleton
                                    data-testid="home-greeting-text-skeleton"
                                    className="h-5 w-40 max-w-full"
                                />
                            ) : name ? (
                                <>
                                    <span className="shrink-0 whitespace-pre">
                                        {`${greeting}, `}
                                    </span>
                                    <TruncatedText text={name} />
                                    <span className="shrink-0">!</span>
                                </>
                            ) : (
                                `${greeting}!`
                            )}
                        </div>
                        {figure}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {isMemberLoading ? (
                            <Skeleton
                                data-testid="home-greeting-tasks-skeleton"
                                className="h-11 w-28 rounded-2xl"
                            />
                        ) : (
                            // Keeps its place, so nothing moves while Bubby is away
                            <div className={away ? "invisible" : undefined}>
                                <SpeechBubble
                                    hatched={hatched}
                                    quests={quests}
                                    line={line?.text ?? null}
                                />
                            </div>
                        )}
                        <div
                            ref={penguinSlotRef}
                            data-testid="home-greeting-slot"
                            className="relative h-18 w-18"
                        >
                            {bursts.map((particle) => (
                                <span
                                    key={particle.id}
                                    aria-hidden="true"
                                    data-testid="home-pet-burst"
                                    className={`animate-float-burst pointer-events-none absolute z-10 text-sm leading-none ${particle.colorClass} ${particle.posClass}`}
                                    style={{ animationDelay: particle.delay }}
                                >
                                    {particle.glyph}
                                </span>
                            ))}
                            {isMemberLoading ? (
                                <div
                                    data-testid="home-greeting-avatar-skeleton"
                                    className="flex h-full w-full items-center justify-center"
                                >
                                    <Skeleton className="h-16 w-16 rounded-full" />
                                </div>
                            ) : docked || away ? null : hatched ? (
                                <button
                                    type="button"
                                    aria-label="Pet your Bubby"
                                    data-testid="home-greeting-pet"
                                    onPointerDown={() => {
                                        clearHoldTimer();
                                        holdFiredRef.current = false;
                                        holdTimerRef.current = setTimeout(() => {
                                            holdFiredRef.current = true;
                                            holdTimerRef.current = null;
                                            feedback.routine("pat", me?.id);
                                            spawnBurst("pat");
                                        }, HOLD_PAT_MS);
                                    }}
                                    onPointerUp={clearHoldTimer}
                                    onPointerLeave={clearHoldTimer}
                                    onPointerCancel={clearHoldTimer}
                                    onClick={() => {
                                        clearHoldTimer();
                                        if (holdFiredRef.current) {
                                            holdFiredRef.current = false;
                                            return;
                                        }
                                        if (me) pet([me.id]);
                                        spawnBurst("tap");
                                    }}
                                    className="relative flex h-full w-full cursor-pointer items-end justify-center"
                                >
                                    <m.span
                                        layoutId={
                                            reduce
                                                ? undefined
                                                : HOME_BUBBY_LAYOUT_ID
                                        }
                                        whileTap={{ y: -3 }}
                                        className="flex h-full w-full items-end justify-center"
                                    >
                                        <Bubby
                                            body={myPenguin?.body ?? body}
                                            mood={myPenguin?.mood ?? mood}
                                            reaction={
                                                myPenguin?.reaction ?? reaction
                                            }
                                            scarf={myPenguin?.scarf}
                                            size="sm"
                                            className="h-18 w-18"
                                            idle
                                            sleepy={sleepy}
                                            decorative
                                        />
                                    </m.span>
                                    {night && <NightZzz />}
                                </button>
                            ) : (
                                <m.div
                                    layoutId={
                                        reduce ? undefined : HOME_BUBBY_LAYOUT_ID
                                    }
                                    data-testid="home-greeting-egg"
                                    className="flex h-full w-full items-end justify-center"
                                >
                                    <BubbyEgg
                                        cracks={doneCount}
                                        accent={myPenguin?.scarf}
                                        size="sm"
                                        className="h-18 w-18"
                                        decorative
                                    />
                                </m.div>
                            )}
                        </div>
                    </div>
                </div>
                {children && (
                    <div className="on-home-block relative mx-auto mt-4 w-full max-w-5xl">
                        {children}
                    </div>
                )}
            </div>
            {notification && (
                <div className="relative mx-auto w-full max-w-5xl">
                    {notification}
                </div>
            )}
            <svg
                aria-hidden="true"
                viewBox="0 0 360 20"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-5 w-full fill-(--bg-canvas) bold:hidden"
            >
                <path d="M0,12 Q30,2 60,10 Q90,18 120,9 Q150,1 180,10 Q210,18 240,8 Q270,0 300,10 Q330,18 360,9 L360,20 L0,20 Z" />
            </svg>
        </section>
    );
}

export default HomeGreetingCard;
