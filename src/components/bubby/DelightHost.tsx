/**
 * DelightHost: mounted once in the app shell.
 * - Checks in the logged-in member for today after every log
 * - Inbox: a soft cue per triage, an inbox-zero celebration once a day
 * - Moments, once per device: a body change per penguin (named for a
 *   partner's), reunion after a feed, full belly (all daily quests), the
 *   weekly snack treat, and a cheer when both partners have fed Bubby today
 * - Sleepy penguins (night, or unfed) yawn once after the app opens
 * - Remembers the household's penguins for the loading screen
 * - Hosts milestone confetti, toasts and the lazy Bubby sheet
 */

import {
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";
import { useBubby } from "../../hooks/useBubby";
import { useActivityCheckins } from "../../hooks/useActivityCheckins";
import { useSafeQueryClient } from "../../hooks/finance/shared";
import { setExerciseActor } from "../../lib/bubby/activity";
import { keys } from "../../lib/queryKeys";
import { evaluateSpendablePostLog } from "../../lib/honestLog";
import type { MonthlyBudgetDetail } from "../../types/finance";
import {
    emitAppEvent,
    onAppEvent,
    type MilestoneToastAction,
} from "../../lib/appEvents";
import { feedback } from "../../lib/delight/feedback";
import { setInboxPending } from "../../lib/delight/inboxState";
import {
    addLocalExercise,
    addSnack,
    hasCelebrated,
    markCelebrated,
    readBubbyStore,
    updateBubbyStore,
} from "../../lib/bubby/storage";
import { allDone } from "../../lib/bubby/quests";
import { yawnTarget } from "../../lib/bubby/moods";
import { snackForWeek, snackLabel } from "../../lib/bubby/snacks";
import { mondayOf, toSgtDateString } from "../../lib/bubby/dates";
import type { BubbyBody } from "../../lib/bubby/body";
import { ConfettiBurst } from "../ui/ConfettiBurst";
import { AnimatePresence } from "motion/react";
import { MilestoneToast, type ToastVariant } from "./MilestoneToast";

const BubbySheet = lazy(() => import("./BubbySheet"));
const ColoursSheet = lazy(() => import("./ColoursSheet"));

interface QueuedToast {
    id: number;
    variant: ToastVariant;
    title: string;
    subtitle?: string;
    primary?: MilestoneToastAction;
}

const MAX_QUEUED_TOASTS = 3;
/** After the greeting's wave (idle callback + 2.5s bubble). */
const YAWN_AFTER_OPEN_MS = 3200;

const BODY_TITLE: Record<Exclude<BubbyBody, "regular">, string> = {
    buff: "Bubby got buff!",
    lean: "Bubby's looking lean!",
    chubby: "Bubby's well fed!",
};

const PAIR_BODY_TITLE: Record<Exclude<BubbyBody, "regular">, string> = {
    buff: "Bubby got buff!",
    lean: "Bubby is looking lean!",
    chubby: "Bubby is well fed!",
};

/** "Bubby got buff!" solo; "Your Bubby…" or "Sam's Bubby…" in a pair. */
function bodyTitle(body: Exclude<BubbyBody, "regular">, whose?: string) {
    return whose ? `${whose} ${PAIR_BODY_TITLE[body]}` : BODY_TITLE[body];
}

export function DelightHost() {
    useActivityCheckins();
    const queryClient = useSafeQueryClient();
    const bubby = useBubby();
    const {
        isReady,
        weeklyQuestsReady,
        monthlyQuestsReady,
        body,
        mood,
        penguins,
        sleepy,
        fedToday,
        dailyQuests,
        weeklyQuests,
        monthlyQuests,
        today,
        me,
        members,
    } = bubby;

    const [toasts, setToasts] = useState<QueuedToast[]>([]);
    /** A sheet is open whose own controls a celebration would cover. */
    const [held, setHeld] = useState(false);
    const [burstKey, setBurstKey] = useState(0);
    const toastSeq = useRef(0);
    const [sheetOpen, setSheetOpen] = useState<boolean | null>(null);
    const [coloursOpen, setColoursOpen] = useState<boolean | null>(null);

    // Snapshot for components outside the providers (the save toast)
    useEffect(() => {
        if (!isReady) return;
        const store = readBubbyStore();
        if (store.snapshot?.body !== body || store.snapshot?.mood !== mood) {
            updateBubbyStore({ snapshot: { body, mood } });
        }
    }, [isReady, body, mood]);

    // The loading screen shows this household next time, before data loads
    useEffect(() => {
        if (penguins.length === 0) return;
        const roster = penguins.map((p) => p.scarf ?? null);
        const prev = readBubbyStore().roster;
        if (JSON.stringify(prev) !== JSON.stringify(roster)) {
            updateBubbyStore({ roster });
        }
    }, [penguins]);

    // Sleepy penguins yawn once, after the app-open greeting has played
    const yawned = useRef(false);
    const sleepyRef = useRef<{ id: string; sleepy: boolean }[]>([]);
    useEffect(() => {
        sleepyRef.current =
            penguins.length > 0
                ? penguins.map((p) => ({ id: p.member.id, sleepy: p.sleepy }))
                : [{ id: "", sleepy }];
    }, [penguins, sleepy]);
    useEffect(() => {
        if (!isReady || yawned.current) return;
        yawned.current = true;
        const timer = window.setTimeout(() => {
            const target = yawnTarget(sleepyRef.current);
            if (target)
                emitAppEvent("bubby:react", { kind: "yawn", ...target });
        }, YAWN_AFTER_OPEN_MS);
        return () => window.clearTimeout(timer);
    }, [isReady]);

    // Local exercise on this device is credited to the member using it
    const meId = me?.id;
    useEffect(() => {
        setExerciseActor(meId);
    }, [meId]);

    // Body changes per penguin (only towards a fuller shape are celebrated)
    useEffect(() => {
        if (!isReady) return;
        const store = readBubbyStore();
        const looks =
            penguins.length > 0
                ? penguins.map((p) => ({
                      id: p.member.id,
                      isMe: p.isMe,
                      body: p.body,
                      whose:
                          penguins.length > 1
                              ? p.isMe
                                  ? "Your"
                                  : `${p.member.display_name}'s`
                              : undefined,
                  }))
                : [{ id: "household", isMe: true, body, whose: undefined }];
        const last = store.lastBodies ?? {};
        const next: Record<string, string> = { ...last };
        for (const look of looks) {
            // The old shared Bubby carries on as yours; a partner's penguin
            // seen for the first time only records its look
            const before =
                last[look.id] ?? (look.isMe ? store.lastBody : undefined);
            if (before && before !== look.body && look.body !== "regular") {
                feedback.milestone("body-change", {
                    dedupeKey: `body:${look.id}:${look.body}:${today}`,
                    title: bodyTitle(look.body, look.whose),
                    primary: { label: "See Bubby", event: "bubby:open-sheet" },
                });
            }
            next[look.id] = look.body;
        }
        if (
            looks.some((l) => last[l.id] !== l.body) ||
            store.lastBody !== body
        ) {
            updateBubbyStore({ lastBodies: next, lastBody: body });
        }
    }, [isReady, penguins, body, today]);

    // Reunion: your penguin is happy again after a feed
    useEffect(() => {
        if (!isReady) return;
        const store = readBubbyStore();
        if (
            store.lastMood &&
            store.lastMood !== "normal" &&
            mood === "normal"
        ) {
            feedback.milestone("reunion", {
                dedupeKey: `reunion:${today}`,
                title: "Welcome back! 🐧",
            });
        }
        if (store.lastMood !== mood) updateBubbyStore({ lastMood: mood });
    }, [isReady, mood, today]);

    // Individual quest completion: toast when a task transitions to done,
    // skipping if its whole tier just finished (the tier milestone handles it)
    const prevQuestDoneRef = useRef<Map<string, boolean> | null>(null);
    useEffect(() => {
        if (!isReady) return;
        const week = mondayOf(today);
        const month = today.slice(0, 7);
        const tiers = [
            {
                periodKey: `${today}:${meId ?? "me"}`,
                quests: dailyQuests,
                ready: true,
            },
            { periodKey: week, quests: weeklyQuests, ready: weeklyQuestsReady },
            {
                periodKey: month,
                quests: monthlyQuests,
                ready: monthlyQuestsReady,
            },
        ];
        const next = new Map<string, boolean>();
        for (const tier of tiers) {
            if (!tier.ready) continue;
            for (const q of tier.quests) {
                const key = `${q.id}:${tier.periodKey}`;
                next.set(key, q.done);
            }
        }
        const prev = prevQuestDoneRef.current;
        prevQuestDoneRef.current = next;
        if (!prev) return;

        for (const tier of tiers) {
            if (!tier.ready || allDone(tier.quests)) continue;
            for (const q of tier.quests) {
                const key = `${q.id}:${tier.periodKey}`;
                if (q.done && prev.get(key) === false) {
                    const icon = q.reward === "food" ? "🍤" : "💪";
                    feedback.milestone("quest-done", {
                        dedupeKey: `quest:${key}`,
                        title: `Task done: ${q.label} ${icon}`,
                        subtitle:
                            q.reward === "food"
                                ? "Fed Bubby"
                                : "Exercised Bubby",
                    });
                }
            }
        }
    }, [
        isReady,
        weeklyQuestsReady,
        monthlyQuestsReady,
        dailyQuests,
        weeklyQuests,
        monthlyQuests,
        today,
        meId,
    ]);

    // Daily quests (per member): full belly
    const dailyDone = allDone(dailyQuests);
    useEffect(() => {
        if (!isReady || !dailyDone || !meId) return;
        feedback.milestone("full-belly", {
            dedupeKey: `full-belly:${today}:${meId}`,
            title: "Full belly! 🍤",
            subtitle: "All of today's quests",
        });
    }, [isReady, dailyDone, meId, today]);

    // Weekly quests (household): a snack treat for the collection
    const weeklyDone = allDone(weeklyQuests);
    useEffect(() => {
        if (!isReady || !weeklyQuestsReady || !weeklyDone) return;
        const week = mondayOf(today);
        const snack = snackForWeek(week);
        const result = feedback.milestone("weekly-treat", {
            dedupeKey: `treat:${week}`,
            title: `Treat: ${snackLabel(snack)}!`,
            subtitle: "Weekly quests done",
            primary: { label: "See Bubby", event: "bubby:open-sheet" },
        });
        if (result !== "duplicate") {
            addSnack({
                id: snack,
                week,
                earnedAt: today,
                quests: weeklyQuests.map((q) => q.id),
                ...(meId ? { earnedBy: meId } : {}),
            });
            emitAppEvent("bubby:store-changed", {});
        }
    }, [isReady, weeklyQuestsReady, weeklyDone, today, weeklyQuests, meId]);

    // Monthly quests (household): a one-off celebration, no collectible
    const monthlyDone = allDone(monthlyQuests);
    useEffect(() => {
        if (!isReady || !monthlyQuestsReady || !monthlyDone) return;
        const month = today.slice(0, 7);
        feedback.milestone("monthly-treat", {
            dedupeKey: `monthly-treat:${month}`,
            title: "Monthly treat! 🎉",
            subtitle: "This month's quests done",
            primary: { label: "See Bubby", event: "bubby:open-sheet" },
        });
    }, [isReady, monthlyQuestsReady, monthlyDone, today]);

    // Both partners fed Bubby today: a small cheer, once a day
    const bothFed =
        members.length >= 2 && members.every((m) => fedToday.has(m.id));
    useEffect(() => {
        if (!isReady || !bothFed) return;
        const key = `both-fed:${today}`;
        if (hasCelebrated(key)) return;
        markCelebrated(key);
        feedback.routine("acknowledge");
    }, [isReady, bothFed, today]);

    // Inbox: a soft cue per triage; inbox zero once per member per day, only
    // when triage this session takes pending from >0 to 0 (never on load)
    const meIdRef = useRef(meId ?? "me");
    useEffect(() => {
        meIdRef.current = meId ?? "me";
    }, [meId]);

    // Honest log: celebrate logging an expense during the end-of-month crunch
    useEffect(() => {
        return onAppEvent("expenseAdded", (detail) => {
            if (!detail) return;
            const currentMonth = toSgtDateString().slice(0, 7);
            const detailEntries =
                queryClient.getQueriesData<MonthlyBudgetDetail | null>({
                    queryKey: keys.budget.detailAll,
                });
            const monthlyEntries =
                queryClient.getQueriesData<MonthlyBudgetDetail>({
                    queryKey: keys.budget.monthlyAll,
                });
            const budget =
                detailEntries.find(
                    ([key, data]) =>
                        key.includes(currentMonth) &&
                        Boolean(data?.categories?.length),
                )?.[1] ??
                monthlyEntries.find(
                    ([key, data]) =>
                        key.includes(currentMonth) &&
                        Boolean(data?.categories?.length),
                )?.[1];
            if (!budget?.categories?.length) return;

            const result = evaluateSpendablePostLog(budget.categories, detail);
            if (!result.isHonestLog) return;

            feedback.milestone("honest-log", {
                dedupeKey: `honest-log:${toSgtDateString()}:${meIdRef.current}`,
                title: "Honest log! 🐧",
                subtitle: result.isTotalOver
                    ? "Logged over budget — streak intact"
                    : "Logging through the crunch",
            });
        });
    }, [queryClient]);

    useEffect(() => {
        let triaged = 0;
        const syncPending = (count: number) => {
            setInboxPending(count);
            emitAppEvent("bubby:store-changed", {});
        };
        const celebrateInboxZero = (clearedCount: number, date: string) => {
            if (clearedCount <= 0) return;
            const result = feedback.milestone("inbox-zero", {
                dedupeKey: `inbox-zero:${date}:${meIdRef.current}`,
                title: "All sorted! 🎉",
                subtitle: `${clearedCount} sorted`,
            });
            if (result !== "duplicate") {
                addLocalExercise(
                    "inbox-clear",
                    date,
                    meIdRef.current === "me" ? null : meIdRef.current,
                );
                emitAppEvent("bubby:store-changed", {});
            }
            triaged = 0;
        };
        const onTriaged = (remaining: number) => {
            triaged += 1;
            syncPending(remaining);
            feedback.routine("triage");
            if (remaining === 0) celebrateInboxZero(triaged, toSgtDateString());
        };
        const offs = [
            onAppEvent("inbox:items-arrived", (d) =>
                syncPending(d.pendingCount),
            ),
            onAppEvent("inbox:item-confirmed", (d) => onTriaged(d.remaining)),
            onAppEvent("inbox:item-discarded", (d) => onTriaged(d.remaining)),
            onAppEvent("inbox:cleared", (d) => {
                syncPending(0);
                celebrateInboxZero(d.clearedCount, d.date || toSgtDateString());
            }),
        ];
        return () => offs.forEach((off) => off());
    }, []);

    // Milestone confetti and toasts (plus global app-error and notice toasts)
    useEffect(() => {
        const enqueueToast = (toast: Omit<QueuedToast, "id">) => {
            toastSeq.current += 1;
            const id = toastSeq.current;
            setToasts((prev) =>
                [...prev, { ...toast, id }].slice(-MAX_QUEUED_TOASTS),
            );
        };
        const offMilestone = onAppEvent("delight:milestone", (detail) => {
            if (detail.confetti) setBurstKey((k) => k + 1);
            if (detail.title) {
                enqueueToast({
                    variant: "milestone",
                    title: detail.title,
                    subtitle: detail.subtitle,
                    primary: detail.primary,
                });
            }
        });
        const offError = onAppEvent("app:error", (detail) => {
            if (detail.title) {
                feedback.routine("error");
                enqueueToast({
                    variant: "error",
                    title: detail.title,
                    subtitle: detail.subtitle,
                });
            }
        });
        const offNotice = onAppEvent("app:notice", (detail) => {
            if (detail.title) {
                enqueueToast({
                    variant: "info",
                    title: detail.title,
                    subtitle: detail.subtitle,
                });
            }
        });
        const offHold = onAppEvent("delight:hold", (detail) =>
            setHeld(detail.held),
        );
        return () => {
            offHold();
            offMilestone();
            offError();
            offNotice();
        };
    }, []);

    // Bubby sheet: one lazy instance, kept mounted after first open for the exit animation
    useEffect(
        () => onAppEvent("bubby:open-sheet", () => setSheetOpen(true)),
        [],
    );
    const closeSheet = useCallback(() => setSheetOpen(false), []);
    useEffect(
        () => onAppEvent("colours:open", () => setColoursOpen(true)),
        [],
    );
    const closeColours = useCallback(() => setColoursOpen(false), []);

    const clearBurst = useCallback(() => setBurstKey(0), []);
    // Errors and notices go first: they can't wait behind a celebration
    const current =
        toasts.find((t) => t.variant !== "milestone") ??
        (held ? undefined : toasts[0]);
    const currentId = current?.id;
    const shiftToast = useCallback(
        () => setToasts((prev) => prev.filter((t) => t.id !== currentId)),
        [currentId],
    );
    const acknowledge = useCallback(() => {
        feedback.routine("acknowledge");
        shiftToast();
    }, [shiftToast]);

    return (
        <>
            {sheetOpen !== null && (
                <Suspense fallback={null}>
                    <BubbySheet isOpen={sheetOpen} onClose={closeSheet} />
                </Suspense>
            )}
            {coloursOpen !== null && (
                <Suspense fallback={null}>
                    <ColoursSheet isOpen={coloursOpen} onClose={closeColours} />
                </Suspense>
            )}
            {burstKey > 0 && (
                <ConfettiBurst key={burstKey} onDone={clearBurst} />
            )}
            <AnimatePresence>
                {current && (
                    <MilestoneToast
                        key={current.id}
                        variant={current.variant}
                        title={current.title}
                        subtitle={current.subtitle}
                        body={body}
                        primaryLabel={current.primary?.label}
                        onPrimary={
                            current.primary?.event
                                ? () => {
                                      emitAppEvent("bubby:open-sheet", {});
                                      shiftToast();
                                  }
                                : undefined
                        }
                        onAcknowledge={
                            current.variant === "milestone"
                                ? acknowledge
                                : shiftToast
                        }
                        onTimeout={shiftToast}
                    />
                )}
            </AnimatePresence>
        </>
    );
}

export default DelightHost;
