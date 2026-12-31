/**
 * Bubby sheet (lazy): a penguin per partner side by side (tap one to pet
 * it), each with a name and two unlabelled meters; then
 * today's, this week's and this month's quests, and the shared snack
 * collection (tap a snack for its details, or to feed it to your penguin). A solo household sees one penguin. Penguins breathe and
 * tilt while the sheet is open, and sleepy ones yawn as it opens. No
 * numbers and no lifetime stats.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import {
    Check,
    ChevronRight,
    Lock,
    Palette,
    Sparkles,
} from "lucide-react";
import { emitAppEvent } from "../../lib/appEvents";
import { feedback } from "../../lib/delight/feedback";
import type { OnboardingTask, OnboardingTaskId } from "../../lib/onboarding";
import { timeBandKey } from "../../lib/bubby/greeting";
import { yawnTarget } from "../../lib/bubby/moods";

import { AnimatedModal, ModalBody, ModalHeader } from "../ui/AnimatedModal";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { MeterBar } from "../ui/MeterBar";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { TooltipPopover } from "../ui/TooltipPopover";
import { TruncatedText } from "../ui/TruncatedText";
import { useBubby, type BubbyPenguin } from "../../hooks/useBubby";
import { useOptionalNavigate } from "../../hooks/useOptionalNavigate";
import { Bubby } from "./Bubby";
import { BubbyEgg } from "./BubbyEgg";
import { FedTodayDots } from "./FedTodayDots";
import { HatchStage } from "./HatchStage";
import { NoSpendButton } from "./NoSpendButton";
import { QuestList } from "./QuestList";
import {
    isQuestSelectable,
    useQuestActions,
} from "../../hooks/useQuestActions";
import { SnackShelf } from "./SnackShelf";
import { goalPath, sectionPagePath } from "../../lib/sectionPaths";

/** Let the sheet slide in before the yawn. */
const SHEET_YAWN_DELAY_MS = 350;

export interface BubbySheetProps {
    isOpen: boolean;
    onClose: () => void;
}

/** Duration to hold a penguin before triggering a pat reaction. */
const HOLD_PAT_MS = 420;
const BURST_LIFETIME_MS = 850;

interface PetBurstParticle {
    id: number;
    glyph: string;
    colorClass: string;
    posClass: string;
    delay: string;
}

const PET_BURST_SPECS: Omit<PetBurstParticle, "id">[] = [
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
        glyph: "♥",
        colorClass: "text-(--pastel-lilac-dark)",
        posClass: "right-1 -top-1",
        delay: "120ms",
    },
];

function PetButton({
    ariaLabel,
    memberId,
    isSnackTarget,
    onPet,
    className = "",
    children,
}: {
    ariaLabel: string;
    memberId?: string;
    isSnackTarget?: boolean;
    onPet: () => void;
    className?: string;
    children: React.ReactNode;
}) {
    const reduce = useReducedMotion();
    const [bursts, setBursts] = useState<PetBurstParticle[]>([]);
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdFiredRef = useRef(false);
    const burstIdRef = useRef(0);
    const burstTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(
        new Set(),
    );

    const clearHoldTimer = useCallback(() => {
        if (holdTimerRef.current !== null) {
            clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        const timers = burstTimersRef.current;
        return () => {
            clearHoldTimer();
            timers.forEach((t) => clearTimeout(t));
            timers.clear();
        };
    }, [clearHoldTimer]);

    const spawnBurst = useCallback(() => {
        if (reduce) return;
        const created = PET_BURST_SPECS.map((spec) => ({
            ...spec,
            id: ++burstIdRef.current,
        }));
        const ids = new Set(created.map((p) => p.id));
        setBursts((prev) => [...prev.slice(-3), ...created].slice(-3));
        const timer = setTimeout(() => {
            setBursts((prev) => prev.filter((p) => !ids.has(p.id)));
            burstTimersRef.current.delete(timer);
        }, BURST_LIFETIME_MS);
        burstTimersRef.current.add(timer);
    }, [reduce]);

    return (
        <div className="relative inline-flex">
            {bursts.map((particle) => (
                <span
                    key={particle.id}
                    aria-hidden="true"
                    className={`animate-float-burst pointer-events-none absolute z-10 text-sm leading-none ${particle.colorClass} ${particle.posClass}`}
                    style={{ animationDelay: particle.delay }}
                >
                    {particle.glyph}
                </span>
            ))}
            <button
                type="button"
                aria-label={ariaLabel}
                data-snack-target={isSnackTarget ? "" : undefined}
                onPointerDown={() => {
                    clearHoldTimer();
                    holdFiredRef.current = false;
                    holdTimerRef.current = setTimeout(() => {
                        holdFiredRef.current = true;
                        holdTimerRef.current = null;
                        feedback.routine("pat", memberId);
                        spawnBurst();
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
                    onPet();
                    spawnBurst();
                }}
                className={className}
            >
                {children}
            </button>
        </div>
    );
}

function Meter({
    kind,
    value,
    icon,
    label,
}: {
    kind: "food" | "exercise";
    value: number;
    icon: string;
    label: string;
}) {
    const fillClass =
        kind === "food"
            ? "bg-(--tone-near) bg-(image:--bar-grad-food)"
            : "bg-(--tone-ok) bg-(image:--bar-grad-exercise)";
    return (
        <div
            className="flex min-w-0 items-center gap-2"
            role="img"
            aria-label={label}
            data-meter-kind={kind}
        >
            <span aria-hidden="true" className="w-5 text-center text-sm">
                {icon}
            </span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-(--meter-track)">
                <div
                    className={`h-full rounded-full progress-fill ${fillClass}`}
                    style={{
                        width: `${Math.round(Math.max(0.04, value) * 100)}%`,
                    }}
                />
            </div>
        </div>
    );
}

function GrowTips() {
    return (
        <TooltipPopover
            title="How Bubby grows"
            ariaLabel="How Bubby grows"
            align="right"
            renderTrigger={(props, isOpen) => (
                <button
                    type="button"
                    aria-expanded={isOpen}
                    {...props}
                    className={`inline-flex min-h-10 items-center rounded-full px-3 text-sm font-bold active:scale-[0.97] transition-press cursor-pointer ${
                        isOpen
                            ? "bg-(--selected) text-(--text-on-pastel)"
                            : "bg-(--oat) text-(--text-ink)"
                    }`}
                >
                    <span>Growth</span>
                </button>
            )}
        >
            <div className="space-y-2 text-left">
                <div className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="shrink-0">
                        🍤
                    </span>
                    <span>Log spend, pet Bubby</span>
                </div>
                <div className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="shrink-0">
                        💪
                    </span>
                    <span>
                        Sort auto-logged, update balances, add to goals, sweep,
                        pay card bills, read recap
                    </span>
                </div>
                <div className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="shrink-0">
                        🤝
                    </span>
                    <span>Shared spend and joint accounts feed everyone</span>
                </div>
            </div>
        </TooltipPopover>
    );
}

/** One partner's penguin: tap to pet, name with a fed-today dot, meters. */
function PenguinCard({
    penguin,
    fed,
    onPet,
}: {
    penguin: BubbyPenguin;
    fed: boolean;
    onPet: () => void;
}) {
    const { member, isMe, condition } = penguin;
    const name = member.display_name;
    const whose = isMe ? "your" : `${name}'s`;
    return (
        <li
            className="flex min-w-0 flex-col items-center gap-2"
            data-testid="bubby-penguin"
            data-member={member.id}
            data-body={penguin.body}
            data-mood={penguin.mood}
        >
            <PetButton
                ariaLabel={`Pet ${whose} Bubby`}
                memberId={member.id}
                isSnackTarget={isMe}
                onPet={onPet}
                className="min-h-11 rounded-3xl cursor-pointer transition-press active:scale-[0.97]"
            >
                <Bubby
                    body={penguin.body}
                    mood={penguin.mood}
                    reaction={penguin.reaction}
                    scarf={penguin.scarf}
                    size="pair"
                    idle
                    sleepy={penguin.sleepy}
                    decorative
                />
            </PetButton>
            <div className="flex w-full min-w-0 items-center justify-center gap-1.5">
                <span
                    aria-hidden="true"
                    data-fed={fed ? "true" : "false"}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-2xs font-bold leading-none ${
                        fed
                            ? "bg-(--tone-ok) text-(--text-on-pastel)"
                            : "bg-(--border-subtle) text-(--text-muted)"
                    }`}
                >
                    {name.charAt(0).toUpperCase()}
                </span>
                <TruncatedText
                    text={name}
                    className="min-w-0 text-xs font-semibold text-(--text-ink)"
                    aria-label={`${name}${fed ? ", fed Bubby today" : ""}`}
                />
            </div>
            <div className="w-full space-y-1.5">
                <Meter
                    kind="food"
                    value={condition.nourishment}
                    icon="🍤"
                    label={`Nourishment, ${whose} Bubby`}
                />
                <Meter
                    kind="exercise"
                    value={condition.fitness}
                    icon="💪"
                    label={`Fitness, ${whose} Bubby`}
                />
            </div>
        </li>
    );
}

const EMPTY_ONBOARDING_QUESTS: OnboardingTask[] = [];
const NOOP = () => {};

/** Unhatched egg card for couple mode: egg + partner name underneath. */
function EggCard({
    penguin,
    cracks,
    wobbling,
    onTap,
}: {
    penguin: BubbyPenguin;
    cracks: number;
    wobbling: boolean;
    onTap: () => void;
}) {
    const name = penguin.member.display_name;
    const whose = penguin.isMe ? "your" : `${name}'s`;
    return (
        <li
            className="flex min-w-0 flex-col items-center gap-2"
            data-testid="bubby-egg-card"
            data-member={penguin.member.id}
        >
            <button
                type="button"
                aria-label={`Tap ${whose} Bubby egg`}
                onClick={onTap}
                className="min-h-11 rounded-3xl cursor-pointer transition-press active:scale-[0.97]"
            >
                <BubbyEgg
                    cracks={cracks}
                    accent={penguin.scarf}
                    size="pair"
                    wobbling={wobbling}
                    decorative
                />
            </button>
            <TruncatedText
                text={name}
                className="min-w-0 text-xs font-semibold text-(--text-ink)"
            />
        </li>
    );
}

export function BubbySheet({ isOpen, onClose }: BubbySheetProps) {
    const {
        body,
        mood,
        reaction,
        condition,
        members,
        dailyQuests,
        weeklyQuests,
        monthlyQuests,
        snacks,
        penguins,
        sleepy,
        fedToday,
        pet,
        hatched = true,
        onboardingQuests = EMPTY_ONBOARDING_QUESTS,
        hatch = NOOP,
        minutes,
    } = useBubby();
    const navigate = useOptionalNavigate();
    const reduce = useReducedMotion();
    const paired = penguins.length > 1;
    const myPenguin = penguins.find((p) => p.isMe) ?? penguins[0];
    const [isHatching, setIsHatching] = useState(false);
    const [eggWobbling, setEggWobbling] = useState(false);
    const [activeTab, setActiveTab] = useState<"quests" | "snacks">("quests");
    const wobbleTimerRef = useRef<number | undefined>(undefined);

    useEffect(() => {
        if (!isOpen) {
            setIsHatching(false);
            setActiveTab("quests");
        }
    }, [isOpen]);

    const handleTapEgg = useCallback(() => {
        setEggWobbling(true);
        window.clearTimeout(wobbleTimerRef.current);
        wobbleTimerRef.current = window.setTimeout(
            () => setEggWobbling(false),
            900,
        );
    }, []);

    useEffect(
        () => () => {
            window.clearTimeout(wobbleTimerRef.current);
        },
        [],
    );

    const handleSelectOnboardingQuest = useCallback(
        (id: OnboardingTaskId) => {
            onClose();
            if (id === "budget") {
                navigate?.(sectionPagePath("spend", "budget"));
            } else if (id === "account") {
                navigate?.(sectionPagePath("accounts", "accounts"));
            } else if (id === "expense") {
                window.dispatchEvent(new Event("openQuickAdd"));
            } else if (id === "plan") {
                navigate?.(goalPath());
            }
        },
        [navigate, onClose],
    );

    const onboardingDoneCount = onboardingQuests.filter((q) => q.done).length;
    const readyToHatch =
        !hatched &&
        onboardingQuests.length > 0 &&
        onboardingDoneCount >= onboardingQuests.length;

    // Sleepy penguins yawn as the sheet opens (not when one wakes mid-sheet)
    const sleepyRef = useRef<{ id: string; sleepy: boolean }[]>([]);
    useEffect(() => {
        sleepyRef.current =
            penguins.length > 0
                ? penguins.map((p) => ({ id: p.member.id, sleepy: p.sleepy }))
                : [{ id: "", sleepy }];
    }, [penguins, sleepy]);
    useEffect(() => {
        if (!isOpen || !hatched) return;
        const timer = window.setTimeout(() => {
            const target = yawnTarget(sleepyRef.current);
            if (target)
                emitAppEvent("bubby:react", { kind: "yawn", ...target });
        }, SHEET_YAWN_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [isOpen, hatched]);
    const onSelectQuest = useQuestActions(onClose);

    return (
        <>
            <AnimatedModal
                isOpen={isOpen}
                onClose={onClose}
                maxWidth="max-w-md"
            >
                <ModalHeader
                    title="Bubby"
                    onClose={onClose}
                    actions={
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    onClose();
                                    emitAppEvent("onboarding:open", {});
                                }}
                                className="inline-flex min-h-10 items-center rounded-full bg-(--oat) px-3 text-sm font-bold text-(--text-ink) hover:brightness-97 dark:hover:brightness-115 active:scale-[0.97] transition-press cursor-pointer"
                            >
                                <span>Guide</span>
                            </button>
                            <GrowTips />
                            <button
                                type="button"
                                aria-label="Colours"
                                onClick={() => {
                                    onClose();
                                    emitAppEvent("colours:open", {});
                                }}
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-(--oat) text-(--text-ink) hover:brightness-97 dark:hover:brightness-115 active:scale-[0.94] transition-press cursor-pointer md:h-10 md:w-10"
                            >
                                <Palette
                                    aria-hidden="true"
                                    className="h-4 w-4"
                                    strokeWidth={2.5}
                                />
                            </button>
                        </div>
                    }
                />
                <ModalBody className="space-y-5">
                    {!hatched ? (
                        <>
                            <div className="flex flex-col items-center gap-3">
                                {paired ? (
                                    <ul
                                        aria-label="Bubby eggs"
                                        className="grid w-full grid-cols-2 gap-3"
                                    >
                                        {penguins.map((p) =>
                                            p.hatched === false || p.isMe ? (
                                                <EggCard
                                                    key={p.member.id}
                                                    penguin={p}
                                                    cracks={
                                                        p.isMe
                                                            ? onboardingDoneCount
                                                            : 0
                                                    }
                                                    wobbling={eggWobbling}
                                                    onTap={handleTapEgg}
                                                />
                                            ) : (
                                                <PenguinCard
                                                    key={p.member.id}
                                                    penguin={p}
                                                    fed={fedToday.has(
                                                        p.member.id,
                                                    )}
                                                    onPet={() =>
                                                        pet([p.member.id])
                                                    }
                                                />
                                            ),
                                        )}
                                    </ul>
                                ) : (
                                    <button
                                        type="button"
                                        aria-label="Tap Bubby egg"
                                        onClick={handleTapEgg}
                                        className="rounded-3xl cursor-pointer transition-press active:scale-[0.97]"
                                    >
                                        <BubbyEgg
                                            cracks={onboardingDoneCount}
                                            size="lg"
                                            wobbling={eggWobbling}
                                            decorative
                                        />
                                    </button>
                                )}

                                <div className="w-full space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-medium text-(--text-muted)">
                                            {readyToHatch
                                                ? "All starter quests done! Tap to hatch."
                                                : "Complete starter quests to hatch Bubby."}
                                        </p>
                                        <Badge
                                            variant={
                                                readyToHatch ? "mint" : "butter"
                                            }
                                            size="sm"
                                            className="shrink-0"
                                        >
                                            {onboardingDoneCount}/
                                            {onboardingQuests.length}
                                        </Badge>
                                    </div>
                                    <MeterBar
                                        value={onboardingDoneCount}
                                        max={Math.max(
                                            1,
                                            onboardingQuests.length,
                                        )}
                                        tone={readyToHatch ? "ok" : "near"}
                                        aria-label="Hatch progress"
                                    />
                                </div>

                                {readyToHatch && (
                                    <Button
                                        variant="primary"
                                        size="lg"
                                        leftIcon={
                                            <Sparkles
                                                className="h-4 w-4"
                                                strokeWidth={2.5}
                                            />
                                        }
                                        onClick={() => setIsHatching(true)}
                                        data-testid="hatch-bubby-btn"
                                        className="w-full"
                                    >
                                        Hatch Bubby
                                    </Button>
                                )}
                            </div>

                            <section
                                aria-label="Starter Quests"
                                className="space-y-2"
                            >
                                <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                    Starter Quests
                                </h3>
                                <ul
                                    aria-label="Starter quests"
                                    className="flex flex-col gap-2"
                                >
                                    {onboardingQuests.map((task) => (
                                        <li
                                            key={task.id}
                                            data-done={
                                                task.done ? "true" : "false"
                                            }
                                            className={`rounded-2xl border transition-colors ${
                                                task.done
                                                    ? "border-transparent bg-(--bg-cream) opacity-75"
                                                    : "border-(--border-subtle) bg-(--bg-card) shadow-slab"
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                disabled={task.done}
                                                onClick={() =>
                                                    handleSelectOnboardingQuest(
                                                        task.id,
                                                    )
                                                }
                                                className={`flex min-h-11 w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold ${
                                                    task.done
                                                        ? "text-(--text-muted)"
                                                        : "cursor-pointer text-(--text-ink) transition-press active:scale-[0.99]"
                                                }`}
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                                        task.done
                                                            ? "border-transparent bg-(--tone-ok) text-(--text-on-pastel)"
                                                            : "border-(--border-field) bg-(--bg-card)"
                                                    }`}
                                                >
                                                    {task.done && (
                                                        <Check
                                                            className="h-3.5 w-3.5"
                                                            strokeWidth={3}
                                                        />
                                                    )}
                                                </span>
                                                <span className="flex min-w-0 flex-1 flex-col">
                                                    <span
                                                        className={`truncate ${task.done ? "line-through" : ""}`}
                                                    >
                                                        {task.label}
                                                    </span>
                                                    <span className="truncate text-xs font-medium text-(--text-muted)">
                                                        {task.description}
                                                    </span>
                                                </span>
                                                {!task.done && (
                                                    <ChevronRight
                                                        className="h-4 w-4 shrink-0 text-(--text-muted)"
                                                        strokeWidth={2.5}
                                                        aria-hidden="true"
                                                    />
                                                )}
                                                {task.done && (
                                                    <span className="sr-only">
                                                        Done
                                                    </span>
                                                )}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </section>

                            <div className="flex items-center gap-2 rounded-2xl border-2 border-dashed border-(--border-subtle) bg-(--bg-cream) px-3 py-2.5 text-xs font-medium text-(--text-muted)">
                                <Lock
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                />
                                <span>
                                    Daily, weekly &amp; monthly quests unlock
                                    after Bubby hatches.
                                </span>
                            </div>
                        </>
                    ) : (
                        <>
                            <div
                                data-band={timeBandKey(minutes)}
                                className="relative -mx-4 -mt-4 overflow-hidden bg-(image:--band-bg) px-4 pt-4 pb-7 sm:-mx-5 sm:-mt-5 sm:px-5 sm:pt-5"
                            >
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 0 80 34"
                                    fill="var(--sky-cloud)"
                                    className="animate-cloud-drift pointer-events-none absolute left-3 top-2 h-7 w-16"
                                >
                                    <path d="M18 30h44a11 11 0 0 0 2-21.8A15 15 0 0 0 36 4a13 13 0 0 0-12.5 9.2A9 9 0 0 0 18 30Z" />
                                </svg>
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 0 80 34"
                                    fill="var(--sky-cloud)"
                                    className="animate-cloud-drift pointer-events-none absolute right-4 top-5 h-6 w-14"
                                    style={{ animationDelay: "-5s" }}
                                >
                                    <path d="M18 30h44a11 11 0 0 0 2-21.8A15 15 0 0 0 36 4a13 13 0 0 0-12.5 9.2A9 9 0 0 0 18 30Z" />
                                </svg>
                                <div className="relative z-10">
                                    {paired ? (
                                        <div className="flex flex-col items-center gap-3">
                                            <ul
                                                aria-label="Penguins"
                                                className="grid w-full grid-cols-2 gap-3"
                                            >
                                                {penguins.map((p) =>
                                                    p.hatched === false ? (
                                                        <EggCard
                                                            key={p.member.id}
                                                            penguin={p}
                                                            cracks={0}
                                                            wobbling={
                                                                eggWobbling
                                                            }
                                                            onTap={handleTapEgg}
                                                        />
                                                    ) : (
                                                        <PenguinCard
                                                            key={p.member.id}
                                                            penguin={p}
                                                            fed={fedToday.has(
                                                                p.member.id,
                                                            )}
                                                            onPet={() =>
                                                                pet([
                                                                    p.member.id,
                                                                ])
                                                            }
                                                        />
                                                    ),
                                                )}
                                            </ul>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center gap-3">
                                            <PetButton
                                                ariaLabel="Pet Bubby"
                                                memberId={myPenguin?.member.id}
                                                isSnackTarget
                                                onPet={() => pet()}
                                                className="rounded-3xl cursor-pointer transition-press active:scale-[0.97]"
                                            >
                                                <Bubby
                                                    body={body}
                                                    mood={mood}
                                                    reaction={reaction}
                                                    size="lg"
                                                    idle
                                                    sleepy={sleepy}
                                                    decorative
                                                />
                                            </PetButton>
                                            <div className="w-full max-w-xs space-y-1.5">
                                                <Meter
                                                    kind="food"
                                                    value={
                                                        condition.nourishment
                                                    }
                                                    icon="🍤"
                                                    label="Nourishment"
                                                />
                                                <Meter
                                                    kind="exercise"
                                                    value={condition.fitness}
                                                    icon="💪"
                                                    label="Fitness"
                                                />
                                            </div>
                                            <FedTodayDots
                                                members={members}
                                                fedToday={fedToday}
                                            />
                                        </div>
                                    )}
                                </div>
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 0 360 20"
                                    preserveAspectRatio="none"
                                    className="pointer-events-none absolute inset-x-0 bottom-0 h-5 w-full fill-(--bg-card)"
                                >
                                    <path d="M0 12 Q30 0 60 10 T120 10 T180 10 T240 10 T300 10 T360 10 L360 20 L0 20 Z" />
                                </svg>
                            </div>

                            <SegmentedTabs<"quests" | "snacks">
                                ariaLabel="Bubby Sanctuary sections"
                                layoutId="bubby-sanctuary-tabs"
                                activeTab={activeTab}
                                onChange={(tab) => {
                                    if (tab !== activeTab) {
                                        feedback.routine("tab");
                                    }
                                    setActiveTab(tab);
                                }}
                                tabs={[
                                    { id: "quests", label: "Quests" },
                                    {
                                        id: "snacks",
                                        label: "Snacks",
                                        badge:
                                            snacks.length > 0 ? (
                                                <Badge
                                                    variant="butter"
                                                    size="sm"
                                                >
                                                    {snacks.length}
                                                </Badge>
                                            ) : undefined,
                                    },
                                ]}
                            />

                            {activeTab === "quests" ? (
                                <m.div
                                    key="quests"
                                    role="tabpanel"
                                    aria-label="Quests"
                                    initial={
                                        reduce
                                            ? false
                                            : { opacity: 0, y: 4 }
                                    }
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{
                                        duration: 0.16,
                                        ease: "easeOut",
                                    }}
                                >
                                    <section
                                        aria-label="Quests"
                                        className="space-y-3"
                                    >
                                        <div>
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                                Today
                                            </h3>
                                            <QuestList
                                                quests={dailyQuests}
                                                label="Today's quests"
                                                onSelect={onSelectQuest}
                                                isSelectable={isQuestSelectable}
                                                renderExtra={(q) =>
                                                    q.id === "log" &&
                                                    !q.done ? (
                                                        <div className="px-3 pb-2.5 pl-10">
                                                            <NoSpendButton />
                                                        </div>
                                                    ) : null
                                                }
                                                className="mt-1.5"
                                            />
                                        </div>
                                        <div>
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                                This Week
                                            </h3>
                                            <QuestList
                                                quests={weeklyQuests}
                                                label="This week's quests"
                                                onSelect={onSelectQuest}
                                                isSelectable={isQuestSelectable}
                                                className="mt-1.5"
                                            />
                                        </div>
                                        {monthlyQuests.length > 0 && (
                                            <div>
                                                <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                                    This Month
                                                </h3>
                                                <QuestList
                                                    quests={monthlyQuests}
                                                    label="This month's quests"
                                                    onSelect={onSelectQuest}
                                                    isSelectable={
                                                        isQuestSelectable
                                                    }
                                                    className="mt-1.5"
                                                />
                                            </div>
                                        )}
                                    </section>
                                </m.div>
                            ) : (
                                <m.div
                                    key="snacks"
                                    role="tabpanel"
                                    aria-label="Snacks"
                                    initial={
                                        reduce
                                            ? false
                                            : { opacity: 0, y: 4 }
                                    }
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{
                                        duration: 0.16,
                                        ease: "easeOut",
                                    }}
                                >
                                    <section aria-label="Snacks">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                            Snacks
                                        </h3>
                                        {snacks.length === 0 ? (
                                            <div className="mt-1.5 space-y-0.5">
                                                <p className="text-xs font-semibold text-(--text-ink)">
                                                    No Snacks
                                                </p>
                                                <p className="text-xs font-medium text-(--text-muted)">
                                                    Finish a week's quests to
                                                    earn a treat.
                                                </p>
                                            </div>
                                        ) : (
                                            <SnackShelf
                                                snacks={snacks}
                                                meId={myPenguin?.member.id}
                                                canFeed={
                                                    hatched &&
                                                    myPenguin?.hatched !== false
                                                }
                                            />
                                        )}
                                    </section>
                                </m.div>
                            )}
                        </>
                    )}
                </ModalBody>
            </AnimatedModal>
            {isOpen && isHatching && (
                <HatchStage
                    body={myPenguin?.body ?? body}
                    scarf={myPenguin?.scarf}
                    onHatched={hatch}
                    onContinue={() => setIsHatching(false)}
                />
            )}
        </>
    );
}

export default BubbySheet;
