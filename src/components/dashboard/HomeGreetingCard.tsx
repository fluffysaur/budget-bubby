/**
 * HomeGreetingCard: the tinted band at the top of Home (runs up behind
 * the app header; tint follows the SGT time of day). Two-line headline with
 * your name, a tasks button that opens the Bubby sheet, and your own penguin
 * (never the partner's) under a small speech bubble with Bubby's nudge.
 * Tapping the penguin pets it. Before hatching it shows the egg and a
 * "Starter n of N" button.
 */

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { m, useReducedMotion } from "motion/react";
import { ChevronRight } from "lucide-react";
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
import { feedback } from "../../lib/delight/feedback";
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
            className="pointer-events-none absolute right-0 top-3 text-2xs font-black leading-none text-(--text-muted)"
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

/** Max distance (px) from the top edge where items start fading out. */
const FADE_ZONE = 44;
/** Fraction of the remaining travel over which an item completes its fade. */
const FADE_SPEED = 0.45;

/** Greeting items that fade independently (headline lines count separately). */
function getFadeItems(content: HTMLElement): HTMLElement[] {
    const items: HTMLElement[] = [];
    content.querySelectorAll<HTMLElement>(":scope > div > *").forEach((el) => {
        if (el.hasAttribute("data-fade-group")) {
            items.push(
                ...Array.from(el.children as HTMLCollectionOf<HTMLElement>),
            );
        } else {
            items.push(el);
        }
    });
    return items;
}

/**
 * Fades each greeting item out progressively as it approaches the top of the
 * scroller (under the header), instead of letting the header edge slice
 * through it. Every item stays fully visible at rest and starts fading at
 * the same point as its centre nears FADE_ZONE, then completes the fade
 * faster over FADE_SPEED of that span so it finishes before overlapping the
 * header bar.
 */
function useFadeOnScroll(
    bandRef: RefObject<HTMLElement | null>,
    contentRef: RefObject<HTMLElement | null>,
) {
    useEffect(() => {
        const scroller = bandRef.current?.closest("main");
        const content = contentRef.current;
        if (!scroller || !content) return;
        const update = () => {
            // The header floats over the scroller
            const edge =
                document.querySelector("header")?.getBoundingClientRect()
                    .bottom ?? scroller.getBoundingClientRect().top;
            getFadeItems(content).forEach((item) => {
                const rect = item.getBoundingClientRect();
                const distance = rect.top + rect.height / 2 - edge;
                const restDistance = distance + scroller.scrollTop;
                const start = Math.max(1, Math.min(FADE_ZONE, restDistance));
                const fadeSpan = Math.max(1, start * FADE_SPEED);
                const traveled = Math.max(0, start - distance);
                const opacity = Math.min(
                    Math.max(1 - traveled / fadeSpan, 0),
                    1,
                );
                item.style.opacity = opacity < 1 ? String(opacity) : "";
            });
        };
        update();
        scroller.addEventListener("scroll", update, { passive: true });
        const resizeObserver = new ResizeObserver(update);
        resizeObserver.observe(content);
        return () => {
            scroller.removeEventListener("scroll", update);
            resizeObserver.disconnect();
            getFadeItems(content).forEach((item) => (item.style.opacity = ""));
        };
    }, [bandRef, contentRef]);
}

const RING_R = 9;
const RING_C = 2 * Math.PI * RING_R;

/** Small progress ring: muted track, accent arc. */
function ProgressRing({ done, total }: { done: number; total: number }) {
    const frac = total > 0 ? done / total : 0;
    return (
        <svg
            aria-hidden="true"
            data-testid="home-greeting-pip"
            width="22"
            height="22"
            viewBox="0 0 22 22"
            className="shrink-0 -rotate-90"
        >
            <circle
                cx="11"
                cy="11"
                r={RING_R}
                fill="none"
                strokeWidth="3"
                stroke="var(--border-subtle)"
            />
            <circle
                cx="11"
                cy="11"
                r={RING_R}
                fill="none"
                strokeWidth="3"
                strokeLinecap="round"
                stroke="var(--pastel-lilac-dark)"
                strokeDasharray={RING_C}
                strokeDashoffset={RING_C * (1 - frac)}
            />
        </svg>
    );
}

interface TasksButtonProps {
    hatched: boolean;
    quests: readonly { done: boolean }[];
}

/** "1 of 3 tasks" pill that opens the Bubby sheet; pops once on all-done. */
function TasksButton({ hatched, quests }: TasksButtonProps) {
    const reduce = useReducedMotion();
    const total = quests.length;
    const done = quests.filter((q) => q.done).length;
    const allDone = total > 0 && done === total;
    const prevAllDone = useRef<boolean | null>(null);
    const [popKey, setPopKey] = useState(0);

    useEffect(() => {
        if (total === 0) return;
        if (prevAllDone.current === false && allDone) {
            setPopKey((k) => k + 1);
        }
        prevAllDone.current = allDone;
    }, [allDone, total]);

    if (total === 0) return null;
    const noun = hatched ? "Today's tasks" : "Starter tasks";
    const aria = allDone
        ? `${noun}, all ${total} done`
        : `${noun}, ${done} of ${total} done`;
    const label = allDone
        ? "All done ✓"
        : hatched
          ? `${done} of ${total} tasks`
          : `Starter ${done} of ${total}`;
    return (
        <m.button
            key={popKey}
            type="button"
            data-testid="home-greeting-tasks"
            aria-label={aria}
            onClick={openSheet}
            initial={
                popKey > 0 && !reduce ? { scale: 0.8, opacity: 0.4 } : false
            }
            animate={{ scale: 1, opacity: 1 }}
            whileTap={reduce ? undefined : { y: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 16 }}
            className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 self-start rounded-full border-2 border-(--border-ink) bg-(--bg-card) py-1 pl-2.5 pr-2 text-sm font-bold text-(--text-ink) shadow-cute-sm"
        >
            <ProgressRing done={done} total={total} />
            <span aria-hidden="true" className="whitespace-nowrap">
                {label}
            </span>
            <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-(--text-muted)"
                strokeWidth={2.5}
            />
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
                    className={`pointer-events-none absolute leading-none text-(--band-star) ${st.cls}`}
                >
                    ✦
                </span>
            ))}
        </>
    );
}

export function HomeGreetingCard() {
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
    useObserveHomeBand(bandRef);
    const contentRef = useRef<HTMLDivElement>(null);
    useFadeOnScroll(bandRef, contentRef);
    const docked = useHomeBubbyDocked();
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
    const punct = night ? " 🥱" : "!";
    const band = timeBandKey(minutes);
    const reduce = useReducedMotion();

    return (
        <section
            aria-label="Greeting"
            data-testid="home-greeting-card"
            data-hatched={hatched ? "true" : "false"}
            data-band={band}
            ref={bandRef}
            className="relative -mx-4 -mt-[calc(var(--header-h)+1.5rem)] overflow-hidden rounded-b-[28px] bg-(image:--band-bg) px-4 pb-4 pt-[calc(var(--header-h)+0.75rem)] text-(--text-ink) sm:-mx-6 sm:px-6"
        >
            <h1 className="sr-only">Home</h1>
            {night && <NightStars />}
            <div
                ref={contentRef}
                className="relative mx-auto flex w-full max-w-5xl items-end gap-3"
            >
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    <div
                        data-testid="home-greeting-text"
                        data-fade-group=""
                        className="min-w-0 font-display text-[28px] font-extrabold leading-[1.05] tracking-tight"
                    >
                        {isMemberLoading ? (
                            <Skeleton
                                data-testid="home-greeting-text-skeleton"
                                className="h-8 w-40 max-w-full"
                            />
                        ) : name ? (
                            <>
                                <span className="block whitespace-pre">
                                    {`${timeOfDay}, `}
                                </span>
                                <span className="flex min-w-0">
                                    <TruncatedText text={name} />
                                    <span className="shrink-0 whitespace-pre">
                                        {punct}
                                    </span>
                                </span>
                            </>
                        ) : (
                            <span className="block whitespace-pre">
                                {`${timeOfDay}${punct}`}
                            </span>
                        )}
                    </div>
                    {isMemberLoading ? (
                        <Skeleton
                            data-testid="home-greeting-tasks-skeleton"
                            className="h-11 w-32 rounded-full"
                        />
                    ) : (
                        <TasksButton hatched={hatched} quests={quests} />
                    )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {!isMemberLoading && line && (
                        <p
                            data-testid="home-greeting-line"
                            className="relative min-w-20 max-w-36 rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) px-3 py-1.5 text-sm font-semibold leading-snug text-(--text-ink)"
                        >
                            {line.text}
                            <span
                                aria-hidden="true"
                                data-testid="home-greeting-tail"
                                className="absolute -bottom-1.5 right-7 h-3 w-3 rotate-45 border-b-2 border-r-2 border-(--border-ink) bg-(--bg-card)"
                            />
                        </p>
                    )}
                    <div
                        ref={penguinSlotRef}
                        data-testid="home-greeting-slot"
                        className="relative h-18 w-18"
                    >
                        {isMemberLoading ? (
                            <div
                                data-testid="home-greeting-avatar-skeleton"
                                className="flex h-full w-full items-center justify-center"
                            >
                                <Skeleton className="h-16 w-16 rounded-full" />
                            </div>
                        ) : docked ? null : hatched ? (
                            <button
                                type="button"
                                aria-label="Pet your Bubby"
                                data-testid="home-greeting-pet"
                                onClick={() => {
                                    if (me) pet([me.id]);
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
        </section>
    );
}

export default HomeGreetingCard;
