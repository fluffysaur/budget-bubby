/**
 * HomeGreetingCard: the top of Home. Your own penguin (never the partner's),
 * a time-of-day headline with your name, Bubby's current line and the quest
 * tier bars. Tapping the penguin pets it; tapping anywhere else opens the
 * Bubby sheet. Before hatching it shows the egg and starter quest progress.
 */

import { useEffect, useMemo } from "react";
import { m } from "motion/react";
import { ChevronRight } from "lucide-react";
import { Card } from "../ui/Card";
import { TruncatedText } from "../ui/TruncatedText";
import { Skeleton } from "../ui/Skeleton";
import { Bubby } from "../bubby/Bubby";
import { BubbyEgg } from "../bubby/BubbyEgg";
import { QuestProgressBars } from "../bubby/QuestProgressBars";
import { useBubby } from "../../hooks/useBubby";
import { useHomeBubbyLine } from "../../hooks/useHomeBubbyLine";
import { emitAppEvent } from "../../lib/appEvents";
import { feedback } from "../../lib/delight/feedback";
import { readBubbyStore, updateBubbyStore } from "../../lib/bubby/storage";
import { GREETING_COOLDOWN_MS } from "../../lib/bubby/greeting";

export interface HomeGreetingCardProps {
    /** Opens the inbox (for the "3 to sort" line). */
    onOpenInbox?: () => void;
}

const openSheet = () => emitAppEvent("bubby:open-sheet", {});

export function HomeGreetingCard({ onOpenInbox }: HomeGreetingCardProps) {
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
        weeklyQuests,
        monthlyQuests,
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

    // Wave once on app-open, at most once per cooldown
    useEffect(() => {
        if (!isReady || !hatched) return;
        const last = readBubbyStore().lastGreetingAt ?? 0;
        if (Date.now() - last < GREETING_COOLDOWN_MS) return;
        updateBubbyStore({ lastGreetingAt: Date.now() });
        if (feedback.hadRecentMilestone(3000)) return;
        emitAppEvent("bubby:react", { kind: "wave", memberId: me?.id });
    }, [isReady, hatched, me?.id]);

    const tiers = useMemo(() => {
        if (!hatched) {
            return [{ label: "Starter", quests: onboardingQuests }];
        }
        return [
            { label: "Today", quests: dailyQuests },
            { label: "Week", quests: weeklyQuests },
            { label: "Month", quests: monthlyQuests },
        ];
    }, [hatched, onboardingQuests, dailyQuests, weeklyQuests, monthlyQuests]);

    const doneCount = onboardingQuests.filter((q) => q.done).length;
    const inboxAction = line?.action === "inbox" && Boolean(onOpenInbox);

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
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-(--border-ink) bg-(--accent-lilac)"
                    >
                        <Skeleton className="h-12 w-12 rounded-xl" />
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
                        className="flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-2xl border-2 border-(--border-ink) bg-(--accent-lilac) pt-0.5 cursor-pointer"
                    >
                        <m.div whileTap={{ y: -4 }} className="h-14 w-14">
                            <Bubby
                                body={myPenguin?.body ?? body}
                                mood={myPenguin?.mood ?? mood}
                                reaction={myPenguin?.reaction ?? reaction}
                                scarf={myPenguin?.scarf}
                                size="sm"
                                className="h-14 w-14"
                                idle
                                sleepy={sleepy}
                                decorative
                            />
                        </m.div>
                    </button>
                ) : (
                    // Not a tab stop: the chevron button is the keyboard
                    // entry point. Taps bubble to the card, opening the sheet.
                    <div
                        data-testid="home-greeting-egg"
                        className="flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-2xl border-2 border-(--border-ink) bg-(--accent-lilac) pt-0.5"
                    >
                        <BubbyEgg
                            cracks={doneCount}
                            accent={myPenguin?.scarf}
                            size="sm"
                            className="h-14 w-14"
                            decorative
                        />
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <div
                        data-testid="home-greeting-text"
                        className="min-w-0 text-lg font-black font-display tracking-tight text-(--text-ink)"
                    >
                        {isMemberLoading ? (
                            <Skeleton
                                data-testid="home-greeting-text-skeleton"
                                className="h-6 w-40 max-w-full"
                            />
                        ) : (
                            <TruncatedText
                                text={
                                    name ? `${timeOfDay}, ${name}` : timeOfDay
                                }
                            />
                        )}
                    </div>
                    {!line ? (
                        <div className="flex min-h-5 items-center">
                            <Skeleton
                                data-testid="home-greeting-line-skeleton"
                                className="h-4 w-28 max-w-full"
                            />
                        </div>
                    ) : inboxAction ? (
                        <button
                            type="button"
                            data-testid="home-greeting-line"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenInbox?.();
                            }}
                            className="flex min-h-11 w-full items-center text-left text-sm font-bold text-(--text-ink) underline decoration-2 underline-offset-2 cursor-pointer"
                        >
                            {line.text}
                        </button>
                    ) : (
                        <p
                            data-testid="home-greeting-line"
                            className="text-sm font-semibold text-(--text-muted)"
                        >
                            {line.text}
                        </p>
                    )}
                </div>
                {/* Keyboard entry point for the sheet */}
                <button
                    type="button"
                    aria-label="Open Bubby"
                    data-testid="home-greeting-open"
                    onClick={(e) => {
                        e.stopPropagation();
                        openSheet();
                    }}
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-(--text-muted) cursor-pointer"
                >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
            {!isMemberLoading && (
                <QuestProgressBars tiers={tiers} className="mt-3" />
            )}
        </Card>
    );
}

export default HomeGreetingCard;
