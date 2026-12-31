/**
 * The one-time welcome to 0.15, over the whole screen: three taps unwrap the
 * new Bubby, then colours, then a few presents about what got smoother. It can
 * be skipped at any step, and played again from What's New.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBubby } from "../../hooks/useBubby";
import { useColourPicker, type ColourPicker } from "../../hooks/useColourPicker";
import {
    SKY_CLASS,
    timeBandKey,
    timeOfDayGreeting,
} from "../../lib/bubby/greeting";
import { feedback } from "../../lib/delight/feedback";
import type { ReleaseNote } from "../../lib/releaseNotes";
import { ColourRows } from "../bubby/ColourRows";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { ConfettiBurst } from "../ui/ConfettiBurst";
import { HomePreview } from "./HomePreview";
import { MyBubby } from "./MyBubby";
import { OldBubby } from "./OldBubby";
import { PresentsGrid } from "./PresentsGrid";

const STEPS = ["unwrap", "colours", "presents"] as const;
type Step = (typeof STEPS)[number];
const TAPS_TO_UNWRAP = 3;
/** The new Bubby celebrates this long before settling down. */
const TA_DA_MS = 1400;

/** Nothing of the app shows through while the welcome comes in. */
const SOLID_BACKDROP = { backgroundColor: "var(--bg-canvas)" };

function Says({ children }: { children: ReactNode }) {
    return (
        <p
            role="status"
            className="relative mx-6 rounded-[22px] bg-(--bg-card) px-5 py-3.5 text-center font-display text-lg font-bold leading-tight text-(--text-ink) shadow-slab wrap-break-word"
        >
            {children}
            <span
                aria-hidden="true"
                className="absolute -bottom-1.5 left-1/2 -ml-2 h-4 w-4 rotate-45 rounded-xs bg-(--bg-card)"
            />
        </p>
    );
}

function UnwrapStep({ onUnwrapped }: { onUnwrapped: () => void }) {
    const { me, hatched, penguins } = useBubby();
    const [taps, setTaps] = useState(0);
    const scarf = (penguins.find((p) => p.isMe) ?? penguins[0])?.scarf;
    const psst = me?.display_name ? `Psst, ${me.display_name}.` : "Psst!";

    const handleTap = () => {
        const next = taps + 1;
        if (next >= TAPS_TO_UNWRAP) {
            feedback.routine("reveal");
            onUnwrapped();
            return;
        }
        feedback.routine(next === 1 ? "unwrap" : "unwrap-more");
        setTaps(next);
    };

    return (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6">
            <div className="w-full">
                <Says>
                    {taps === 0
                        ? `${psst} Tap ${hatched ? "me" : "the egg"}!`
                        : taps === 1
                          ? "Ooh, that tickles"
                          : "One more!"}
                </Says>
            </div>
            <button
                type="button"
                aria-label={`Tap to unwrap, ${TAPS_TO_UNWRAP - taps} left`}
                data-testid="unwrap-bubby"
                onClick={handleTap}
                className="-mt-8 cursor-pointer rounded-full"
            >
                <span
                    key={taps}
                    className={`block ${taps > 0 ? "animate-egg-tap" : "animate-present-wiggle"}`}
                >
                    <OldBubby
                        hatched={hatched}
                        scarf={scarf}
                        tickled={taps > 0}
                    />
                </span>
            </button>
            <div className="flex flex-col items-center gap-3">
                <p className="text-sm text-(--text-muted)">Tap to unwrap</p>
                <div aria-hidden="true" className="flex gap-2">
                    {Array.from({ length: TAPS_TO_UNWRAP }, (_, i) => (
                        <span
                            key={i}
                            className={`h-3 w-3 rounded-full transition-colors ${i < taps ? "bg-(--peony)" : "bg-(--text-ink)/15"}`}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}

function ColoursStep({
    picker,
    onNext,
}: {
    picker: ColourPicker;
    onNext: () => void;
}) {
    const { me, minutes } = useBubby();
    const [taDa, setTaDa] = useState(true);
    const greeting = `Good ${timeOfDayGreeting(minutes).toLowerCase()}`;

    useEffect(() => {
        const timer = setTimeout(() => setTaDa(false), TA_DA_MS);
        return () => clearTimeout(timer);
    }, []);

    return (
        <>
            <ConfettiBurst />
            <Says>Ta-da! Now paint our Home</Says>
            <div className="relative mx-auto mt-5 min-h-36 w-75 max-w-full flex-1 basis-36">
                <div className="absolute inset-x-0 bottom-0 h-full max-h-62">
                    <HomePreview
                        band={timeBandKey(minutes)}
                        greeting={
                            me?.display_name
                                ? `${greeting}, ${me.display_name}`
                                : greeting
                        }
                    />
                </div>
                <div className="animate-bubby-hatch-pop absolute -right-3 -bottom-1.5">
                    <MyBubby
                        size="lg"
                        className="h-35! w-35!"
                        reaction={taDa ? "celebrate" : null}
                    />
                </div>
            </div>
            <div className="relative px-4 pb-4">
                <div className="mb-3 rounded-[22px] bg-(--bg-card) px-3 py-4 shadow-slab">
                    <ColourRows
                        picker={picker}
                        onPickBubby={() => feedback.routine("pet", me?.id)}
                    />
                </div>
                <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    data-feel="tab"
                    onClick={onNext}
                >
                    Looks good
                </Button>
            </div>
        </>
    );
}

function PresentsStep({
    note,
    onFinish,
    onSeeAll,
}: {
    note: ReleaseNote;
    onFinish: () => void;
    onSeeAll: () => void;
}) {
    const [opened, setOpened] = useState<number[]>([]);
    const items = note.items.slice(0, note.presents);
    const allOpen = opened.length >= items.length;

    return (
        <>
            {allOpen && <ConfettiBurst />}
            <Says>
                {allOpen
                    ? "That's everything. Ready?"
                    : opened.length > 0
                      ? "Keep going!"
                      : "I brought you presents"}
            </Says>
            <div className="mt-4 -mb-2 flex justify-center">
                <MyBubby
                    size="pair"
                    reaction={allOpen ? "celebrate" : null}
                />
            </div>
            <div className="flex-1 px-4">
                <PresentsGrid
                    items={items}
                    opened={opened}
                    onOpen={(index) => setOpened((prev) => [...prev, index])}
                />
            </div>
            <div className="flex flex-col items-center gap-1 px-4 pt-4 pb-2">
                <Button
                    variant={allOpen ? "primary" : "secondary"}
                    size="lg"
                    className="w-full"
                    data-feel="save"
                    onClick={onFinish}
                >
                    Let's go
                </Button>
                <Button variant="ghost" size="sm" onClick={onSeeAll}>
                    See all changes
                </Button>
            </div>
        </>
    );
}

function WelcomeSteps({
    picker,
    note,
    onClose,
    onSeeAll,
}: {
    picker: ColourPicker;
    note: ReleaseNote;
    onClose: () => void;
    onSeeAll: () => void;
}) {
    const { minutes, isMemberLoading } = useBubby();
    const [step, setStep] = useState<Step>("unwrap");
    const stepRef = useRef<HTMLDivElement>(null);
    const mounted = useRef(false);

    useEffect(() => {
        if (mounted.current) stepRef.current?.focus({ preventScroll: true });
        mounted.current = true;
    }, [step]);

    return (
        <div
            className={`flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain ${SKY_CLASS[timeBandKey(minutes)]}`}
        >
            <div className="mx-auto flex w-full max-w-md flex-1 flex-col pt-[calc(0.5rem+env(safe-area-inset-top,0px))] pb-[env(safe-area-inset-bottom,0px)]">
                <div className="flex min-h-13 shrink-0 items-center justify-between pr-2 pl-5">
                    <span
                        role="img"
                        aria-label={`Step ${STEPS.indexOf(step) + 1} of ${STEPS.length}`}
                        className="flex gap-1.5"
                    >
                        {STEPS.map((id) => (
                            <span
                                key={id}
                                className={`h-2 rounded-full ${id === step ? "w-5 bg-(--peony)" : "w-2 bg-(--text-ink)/20"}`}
                            />
                        ))}
                    </span>
                    <Button variant="ghost" size="sm" onClick={onClose}>
                        Skip
                    </Button>
                </div>
                {/* The name and the hatched egg decide the first words */}
                {!isMemberLoading && (
                    <div
                        key={step}
                        ref={stepRef}
                        tabIndex={-1}
                        data-testid={`welcome-${step}`}
                        className="animate-enter flex flex-1 flex-col pt-2 focus:outline-none"
                    >
                        {step === "unwrap" && (
                            <UnwrapStep
                                onUnwrapped={() => setStep("colours")}
                            />
                        )}
                        {step === "colours" && (
                            <ColoursStep
                                picker={picker}
                                onNext={() => setStep("presents")}
                            />
                        )}
                        {step === "presents" && (
                            <PresentsStep
                                note={note}
                                onFinish={onClose}
                                onSeeAll={onSeeAll}
                            />
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export interface BigWelcomeProps {
    isOpen: boolean;
    /** Skipped or finished: both count as seen. */
    onClose: () => void;
    note: ReleaseNote;
    onSeeAll: () => void;
}

export function BigWelcome({
    isOpen,
    onClose,
    note,
    onSeeAll,
}: BigWelcomeProps) {
    // Lives out here so a save that fails after closing is still reported
    const picker = useColourPicker(isOpen);
    const leave = (then: () => void) => () => {
        picker.clearError();
        then();
    };
    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={leave(onClose)}
            variant="fullscreen"
            ariaLabel="Meet the new Bubby"
            backdropStyle={SOLID_BACKDROP}
            data-testid="big-welcome"
        >
            <WelcomeSteps
                picker={picker}
                note={note}
                onClose={leave(onClose)}
                onSeeAll={leave(onSeeAll)}
            />
        </AnimatedModal>
    );
}

export default BigWelcome;
