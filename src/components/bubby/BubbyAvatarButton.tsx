/**
 * Live Bubby in the header, showing the logged-in user's own penguin (or
 * unhatched egg before starter quests are complete). A peony dot shows while
 * the logged-in user still has today's daily quests to do, and turns into a
 * mint tick once they are all done. Tapping only
 * opens the Bubby sheet (which shows both partners' Bubbies in couple
 * households); petting happens on the penguins inside the sheet.
 * The first log of the day floats a 🍤 pip off the avatar.
 */

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useBubby } from "../../hooks/useBubby";
import { emitAppEvent, onAppEvent } from "../../lib/appEvents";
import { Bubby } from "./Bubby";
import { BubbyEgg } from "./BubbyEgg";
import { Skeleton } from "../ui";

export interface BubbyAvatarButtonProps {
    className?: string;
}

export function BubbyAvatarButton({ className = "" }: BubbyAvatarButtonProps) {
    const {
        body,
        mood,
        reaction,
        me,
        penguins,
        dailyQuests = [],
        hatched = true,
        isMemberLoading = false,
        isReady = true,
        onboardingQuests = [],
    } = useBubby();
    const myPenguin = penguins.find((p) => p.isMe) ?? penguins[0];
    const doneCount = onboardingQuests.filter((q) => q.done).length;
    const readyToHatch =
        !hatched &&
        onboardingQuests.length > 0 &&
        doneCount >= onboardingQuests.length;
    // dailyQuests is already computed for the logged-in member only. Gate on
    // isReady so the dot doesn't flash before checkins/expenses have loaded.
    const questsKnown =
        hatched && isReady && !isMemberLoading && dailyQuests.length > 0;
    const hasTasksToDo = questsKnown && dailyQuests.some((q) => !q.done);
    const allDone = questsKnown && !hasTasksToDo;
    const [pipKey, setPipKey] = useState(0);
    const meId = me?.id;

    useEffect(
        () =>
            onAppEvent("day:logged", (detail) => {
                if (detail.firstForDate && detail.memberId === meId) {
                    setPipKey((k) => k + 1);
                }
            }),
        [meId],
    );

    useEffect(() => {
        if (!pipKey) return;
        const timer = window.setTimeout(() => setPipKey(0), 450);
        return () => window.clearTimeout(timer);
    }, [pipKey]);

    return (
        <button
            type="button"
            aria-label={
                isMemberLoading
                    ? "Loading Bubby"
                    : hatched
                      ? hasTasksToDo
                          ? "Bubby, tasks to do"
                          : allDone
                            ? "Bubby, all done"
                            : "Bubby"
                      : "Bubby Egg"
            }
            aria-busy={isMemberLoading || undefined}
            data-testid="bubby-avatar"
            data-body={myPenguin?.body ?? body}
            data-mood={myPenguin?.mood ?? mood}
            data-hatched={
                isMemberLoading ? "loading" : hatched ? "true" : "false"
            }
            onClick={() => {
                if (isMemberLoading) return;
                emitAppEvent("bubby:open-sheet", {});
            }}
            className={`relative flex h-8.5 w-8.5 shrink-0 items-end justify-center rounded-full border border-(--border-slab) bg-(--pill-home) shadow-slab after:absolute after:-inset-1.25 after:content-[''] cursor-pointer active:scale-[0.94] transition-press ${className}`}
        >
            <span className="flex h-full w-full items-end justify-center overflow-hidden rounded-full pt-0.5">
                {isMemberLoading ? (
                    <Skeleton
                        data-testid="bubby-avatar-skeleton"
                        className="h-7 w-7 rounded-full self-center"
                    />
                ) : !hatched ? (
                    <BubbyEgg
                        cracks={doneCount}
                        accent={myPenguin?.scarf}
                        size="xs"
                        className="h-7.5 w-7.5"
                        decorative
                    />
                ) : (
                    <Bubby
                        body={myPenguin?.body ?? body}
                        mood={myPenguin?.mood ?? mood}
                        reaction={myPenguin?.reaction ?? reaction}
                        scarf={myPenguin?.scarf}
                        size="xs"
                        className="h-7.5 w-7.5"
                        decorative
                    />
                )}
            </span>
            {!isMemberLoading && hasTasksToDo && (
                <span
                    aria-hidden="true"
                    data-testid="bubby-tasks-dot"
                    className="pointer-events-none absolute top-0 right-0 h-2.5 w-2.5 rounded-full bg-(--peony) ring-2 ring-(--bg-canvas) animate-pop"
                />
            )}
            {allDone && (
                <span
                    aria-hidden="true"
                    data-testid="bubby-done-badge"
                    className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-3.75 w-3.75 items-center justify-center rounded-full bg-(--tone-ok) text-(--text-on-pastel) ring-2 ring-(--bg-canvas) animate-pop"
                >
                    <Check className="h-2.5 w-2.5" strokeWidth={3.5} />
                </span>
            )}
            {!isMemberLoading && readyToHatch && (
                <span
                    aria-hidden="true"
                    data-testid="bubby-egg-ready-dot"
                    className="pointer-events-none absolute top-0 right-0 h-2.5 w-2.5 rounded-full bg-(--tone-near) ring-2 ring-(--bg-canvas)"
                />
            )}
            {!isMemberLoading && hatched && pipKey > 0 && (
                <span
                    key={pipKey}
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-full border-2 border-(--border-ink) bg-(--pastel-butter) px-1 text-2xs leading-4 animate-pip-float"
                >
                    🍤
                </span>
            )}
        </button>
    );
}

export default BubbyAvatarButton;
