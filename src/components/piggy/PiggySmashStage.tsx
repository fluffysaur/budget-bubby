/**
 * Fullscreen spotlight modal for smashing a Piggy Bank (in the style of HatchStage).
 * Full piggies break apart with confetti and fanfare in 1 tap; early smashes crack
 * open with a smaller sound and no confetti.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Sparkles, Target } from "lucide-react";
import type { SavingsGoal } from "../../types/finance";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { ConfettiBurst } from "../ui/ConfettiBurst";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";
import {
    playPiggyCrackSound,
    playPiggySmashSound,
} from "../../lib/soundEffects";
import { PiggyArt } from "./PiggyArt";

const SPOTLIGHT_BACKDROP_STYLE = {
    background:
        "radial-gradient(circle at center, rgba(247, 168, 201, 0.20) 0%, rgba(16, 14, 22, 0.86) 48%, rgba(6, 5, 10, 0.96) 100%)",
    backdropFilter: "blur(6px)",
};

export interface PiggySmashStageProps {
    isOpen: boolean;
    piggyName: string;
    total: number;
    mode: "full" | "early";
    onConfirmSmash: () => Promise<SavingsGoal | null>;
    onSeeGoal?: (goal: SavingsGoal) => void;
    onStartNew: () => void;
    onClose: () => void;
}

export function PiggySmashStage({
    isOpen,
    piggyName,
    total,
    mode,
    onConfirmSmash,
    onSeeGoal,
    onStartNew,
    onClose,
}: PiggySmashStageProps) {
    const [smashed, setSmashed] = useState(false);
    const [createdGoal, setCreatedGoal] = useState<SavingsGoal | null>(null);
    const [isSmashing, setIsSmashing] = useState(false);
    const [showConfetti, setShowConfetti] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const doneBtnRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!isOpen) {
            setSmashed(false);
            setCreatedGoal(null);
            setIsSmashing(false);
            setShowConfetti(false);
            setError(null);
        }
    }, [isOpen]);

    useEffect(() => {
        if (smashed) {
            doneBtnRef.current?.focus({ preventScroll: true });
        }
    }, [smashed]);

    const handleTapPiggy = useCallback(async () => {
        if (smashed || isSmashing) return;
        setIsSmashing(true);
        setError(null);
        try {
            const goal = await onConfirmSmash();
            setCreatedGoal(goal);
            setSmashed(true);
            try {
                if (mode === "full") {
                    playPiggySmashSound();
                } else {
                    playPiggyCrackSound();
                }
            } catch {
                // Audio optional in headless/muted environments
            }
            if (mode === "full") {
                setShowConfetti(true);
            }
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not smash piggy",
            );
        } finally {
            setIsSmashing(false);
        }
    }, [smashed, isSmashing, onConfirmSmash, mode]);

    const prompt =
        mode === "full" ? "Tap piggy to smash!" : "Tap piggy to crack open";

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            variant="spotlight"
            closeOnBackdropClick={smashed}
            closeOnEscape={true}
            ariaLabel={`Smash ${piggyName}`}
            data-testid="piggy-smash-stage"
            backdropStyle={SPOTLIGHT_BACKDROP_STYLE}
        >
            {showConfetti && (
                <ConfettiBurst onDone={() => setShowConfetti(false)} />
            )}
            <div className="flex w-full max-w-xs flex-col items-center gap-5 text-center">
                {!smashed ? (
                    <>
                        <button
                            type="button"
                            data-testid="piggy-smash-target"
                            disabled={isSmashing}
                            aria-label={prompt}
                            onClick={() => void handleTapPiggy()}
                            className="relative flex h-48 w-48 items-center justify-center rounded-full bg-(--pastel-pink-light) shadow-dock cursor-pointer transition-press active:scale-[0.97] disabled:opacity-70"
                        >
                            <PiggyArt
                                mood={mode === "full" ? "full" : "idle"}
                                size="lg"
                                bouncing={mode === "full"}
                            />
                        </button>

                        <div className="space-y-1.5">
                            <p className="text-xl font-extrabold font-display tracking-tight text-white drop-shadow-sm">
                                {isSmashing ? "Smashing..." : prompt}
                            </p>
                            <p className="text-sm font-bold text-white/80">
                                <TruncatedText text={piggyName} />
                            </p>
                            {total > 0 ? (
                                <p className="text-xs font-semibold text-white/75">
                                    Converts{" "}
                                    <CurrencyText
                                        amount={total}
                                        className="font-extrabold text-white"
                                    />{" "}
                                    into a Goal
                                </p>
                            ) : (
                                <p className="text-xs font-semibold text-white/75">
                                    Retires to Trophy Shelf
                                </p>
                            )}
                        </div>

                        {error && (
                            <Alert variant="danger" title="Smash failed">
                                {error}
                            </Alert>
                        )}

                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={onClose}
                                className="text-white/80 hover:text-white hover:bg-white/10"
                            >
                                Cancel
                            </Button>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="relative flex h-48 w-48 items-center justify-center rounded-full bg-(--pastel-pink-light) shadow-dock">
                            <PiggyArt
                                mood={mode === "full" ? "smashed" : "cracked"}
                                size="lg"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-(--pastel-butter) px-3 py-1 text-xs font-semibold text-(--text-on-pastel)">
                                <Sparkles
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2.5}
                                />
                                {mode === "full" ? "Smashed!" : "Cracked open"}
                            </span>
                            <h2 className="text-2xl font-extrabold font-display tracking-tight text-white pt-1">
                                <CurrencyText
                                    amount={total}
                                    size="hero"
                                    className="text-white"
                                />
                            </h2>
                            <p className="text-sm font-bold text-white/80">
                                <TruncatedText text={piggyName} />
                            </p>
                            {createdGoal ? (
                                <p className="text-xs font-semibold text-white/75">
                                    Converted to Goal
                                </p>
                            ) : (
                                <p className="text-xs font-semibold text-white/75">
                                    Retired to Trophy Shelf
                                </p>
                            )}
                        </div>

                        <div className="flex w-full flex-col gap-2.5 sm:flex-row">
                            <Button
                                ref={doneBtnRef}
                                variant="secondary"
                                size="md"
                                onClick={onClose}
                                className="flex-1"
                            >
                                Done
                            </Button>
                            {createdGoal && onSeeGoal ? (
                                <Button
                                    variant="primary"
                                    size="md"
                                    leftIcon={<Target className="h-4 w-4" />}
                                    onClick={() => {
                                        onClose();
                                        onSeeGoal(createdGoal);
                                    }}
                                    data-testid="smash-see-goal-btn"
                                    className="flex-1"
                                >
                                    See goal
                                </Button>
                            ) : (
                                <Button
                                    variant="primary"
                                    size="md"
                                    leftIcon={<Plus className="h-4 w-4" />}
                                    onClick={() => {
                                        onClose();
                                        onStartNew();
                                    }}
                                    className="flex-1"
                                >
                                    New Piggy
                                </Button>
                            )}
                        </div>
                    </>
                )}
            </div>
        </AnimatedModal>
    );
}
