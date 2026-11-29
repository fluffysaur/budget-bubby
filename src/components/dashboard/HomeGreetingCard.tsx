/**
 * HomeGreetingCard: the slim top row of Home. Your own penguin (never the
 * partner's), a time-of-day headline with your name, Bubby's nudge and a
 * small "Today n/N" quest pip. Tapping the penguin pets it; tapping anywhere
 * else opens the Bubby sheet. Before hatching it shows the egg and a
 * "Starter n/N" pip.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { Card } from "../ui/Card";
import { TruncatedText } from "../ui/TruncatedText";
import { Skeleton } from "../ui/Skeleton";
import { Bubby } from "../bubby/Bubby";
import { BubbyEgg } from "../bubby/BubbyEgg";
import { useBubby } from "../../hooks/useBubby";
import { useHomeBubbyLine } from "../../hooks/useHomeBubbyLine";
import { emitAppEvent } from "../../lib/appEvents";
import { feedback } from "../../lib/delight/feedback";
import { readBubbyStore, updateBubbyStore } from "../../lib/bubby/storage";
import { GREETING_COOLDOWN_MS } from "../../lib/bubby/greeting";

const openSheet = () => emitAppEvent("bubby:open-sheet", {});

const EMPTY_QUESTS: readonly { done: boolean }[] = [];

/** Tiny floating "zzz" on the penguin at night. Static under reduced motion. */
function NightZzz() {
    const reduce = useReducedMotion();
    return (
        <m.span
            aria-hidden="true"
            data-testid="home-greeting-zzz"
            className="pointer-events-none absolute -top-0.5 right-0 text-2xs font-black leading-none text-(--text-muted)"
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

interface QuestPipProps {
    label: string;
    quests: readonly { done: boolean }[];
}

/** "Today 2/4" with dots; "Today ✓" (one-off pop) when everything is done. */
function QuestPip({ label, quests }: QuestPipProps) {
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
    const summary = allDone
        ? `${label}: all ${total} done`
        : `${label}: ${done} of ${total} done`;
    return (
        <m.div
            key={popKey}
            data-testid="home-greeting-pip"
            role="img"
            aria-label={summary}
            initial={
                popKey > 0 && !reduce ? { scale: 0.8, opacity: 0.4 } : false
            }
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 16 }}
            className="flex shrink-0 flex-col items-end gap-1"
        >
            <span
                aria-hidden="true"
                className="text-xs font-bold text-(--text-ink)"
            >
                {allDone ? `${label} ✓` : `${label} ${done}/${total}`}
            </span>
            {!allDone && (
                <span
                    aria-hidden="true"
                    className="flex gap-0.5 text-2xs leading-none text-(--text-muted)"
                >
                    {quests.map((q, i) => (
                        <span key={i}>{q.done ? "●" : "○"}</span>
                    ))}
                </span>
            )}
        </m.div>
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
    const pipLabel = hatched ? "Today" : "Starter";
    const pipQuests = hatched
        ? (dailyQuests ?? EMPTY_QUESTS)
        : onboardingQuests;
    const punct = night ? " 🥱" : "!";

    return (
        <Card
            role="region"
            aria-label="Greeting"
            elevation="sm"
            padding="sm"
            className="cursor-pointer"
            data-testid="home-greeting-card"
            data-hatched={hatched ? "true" : "false"}
            onClick={openSheet}
        >
            <h1 className="sr-only">Home</h1>
            <div className="flex items-center gap-3">
                {isMemberLoading ? (
                    <div
                        data-testid="home-greeting-avatar-skeleton"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--accent-lilac)"
                    >
                        <Skeleton className="h-8 w-8 rounded-lg" />
                    </div>
                ) : hatched ? (
                    <button
                        type="button"
                        aria-label="Pet your Bubby"
                        data-testid="home-greeting-pet"
                        onClick={(e) => {
                            e.stopPropagation();
                            if (me) pet([me.id]);
                        }}
                        className="relative flex h-11 w-11 shrink-0 items-end justify-center rounded-xl border-2 border-(--border-ink) bg-(--accent-lilac) cursor-pointer"
                    >
                        <span className="absolute inset-0 overflow-hidden rounded-[10px]">
                            <m.span
                                whileTap={{ y: -3 }}
                                className="flex h-full w-full items-end justify-center"
                            >
                                <Bubby
                                    body={myPenguin?.body ?? body}
                                    mood={myPenguin?.mood ?? mood}
                                    reaction={myPenguin?.reaction ?? reaction}
                                    scarf={myPenguin?.scarf}
                                    size="sm"
                                    className="h-9 w-9"
                                    idle
                                    sleepy={sleepy}
                                    decorative
                                />
                            </m.span>
                        </span>
                        {night && <NightZzz />}
                    </button>
                ) : (
                    <div
                        data-testid="home-greeting-egg"
                        className="flex h-11 w-11 shrink-0 items-end justify-center overflow-hidden rounded-xl border-2 border-(--border-ink) bg-(--accent-lilac)"
                    >
                        <BubbyEgg
                            cracks={doneCount}
                            accent={myPenguin?.scarf}
                            size="sm"
                            className="h-9 w-9"
                            decorative
                        />
                    </div>
                )}
                {/* The one extra tab stop: opens the sheet from the keyboard */}
                <button
                    type="button"
                    data-testid="home-greeting-open"
                    onClick={(e) => {
                        e.stopPropagation();
                        openSheet();
                    }}
                    className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left cursor-pointer"
                >
                    <span
                        data-testid="home-greeting-text"
                        className="flex min-w-0 text-base font-black font-display tracking-tight text-(--text-ink)"
                    >
                        {isMemberLoading ? (
                            <Skeleton
                                data-testid="home-greeting-text-skeleton"
                                className="h-5 w-36 max-w-full"
                            />
                        ) : (
                            <>
                                <span className="shrink-0 whitespace-pre">
                                    {name ? `${timeOfDay}, ` : timeOfDay}
                                </span>
                                {name && <TruncatedText text={name} />}
                                <span className="shrink-0 whitespace-pre">
                                    {punct}
                                </span>
                            </>
                        )}
                    </span>
                    {!line ? (
                        <span className="flex min-h-4 items-center">
                            <Skeleton
                                data-testid="home-greeting-line-skeleton"
                                className="h-3.5 w-24 max-w-full"
                            />
                        </span>
                    ) : (
                        <span
                            data-testid="home-greeting-line"
                            className="truncate text-sm font-semibold text-(--text-muted)"
                        >
                            {line.text}
                        </span>
                    )}
                </button>
                {!isMemberLoading && (
                    <QuestPip label={pipLabel} quests={pipQuests} />
                )}
            </div>
        </Card>
    );
}

export default HomeGreetingCard;
