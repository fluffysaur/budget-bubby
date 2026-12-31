/**
 * One place for delight feedback, so the guardrails live together:
 * - sounds go through soundEffects (gated on the user's sound toggle)
 * - haptics go through `haptics` (gated on the toggle and reduced motion;
 *   a no-op on iOS Safari, which has no navigator.vibrate)
 * - confetti is skipped under prefers-reduced-motion
 * - at most one big celebration per 8s; extra ones degrade to a routine cue
 * - dedupe keys so a milestone plays once (e.g. inbox zero once a day)
 * - Bubby reactions are dispatched as `bubby:react`
 *
 * Nothing here awaits anything: callers fire it after their save resolves
 * and carry on closing or navigating.
 */

import { haptics } from "../haptics";
import { markSoundCue } from "./cueClock";
import {
    playBubbyChirp,
    playCelebration,
    playChaChingSound,
    playChomp,
    playCloudPuff,
    playDeleteThud,
    playErrorNudge,
    playHatchFanfare,
    playHeadPatCoo,
    playKeypadBackspace,
    playKeypadTap,
    playNoSpendStamp,
    playOrbPluck,
    playQuestCheck,
    playSaveChime,
    playSnackHop,
    playSoftPop,
    playStarTwinkle,
    playSuccessSound,
    playSwitchClick,
    playSwitchOff,
    playSwitchOn,
    playTabPop,
    playWhisperClose,
    playWhisperOpen,
} from "../soundEffects";
import {
    emitAppEvent,
    type BubbyReaction,
    type MilestoneKind,
    type MilestoneToastAction,
} from "../appEvents";
import { hasCelebrated, markCelebrated } from "../bubby/storage";

/**
 * The ladder, weakest to strongest, so small actions stay small:
 * 1 whisper: open, close, refresh, press (haptic only, the save chimes)
 * 2 tap: tab, chip, switch-on, switch-off, keypad, backspace, unwrap
 * 3 action: fab, save, edit, triage
 * 4 reward: add, no-spend, bill-paid, quest-done, present
 * 5 celebration: goal-complete, inbox-zero, body-change, reveal, all-open
 * ! careful: delete, error
 * `tapFeedback` gives every control rung 1 or 2 unless it plays its own cue.
 */
export type RoutineKind =
    | "open"
    | "close"
    | "press"
    | "refresh"
    | "switch-on"
    | "switch-off"
    | "error"
    | "add"
    | "edit"
    | "delete"
    | "no-spend"
    | "snack"
    | "triage"
    | "pet"
    | "pat"
    | "goal-deposit"
    | "acknowledge"
    | "fab"
    | "tab"
    | "save"
    | "chip"
    | "cloud"
    | "star"
    | "keypad"
    | "backspace"
    | "snack-hop"
    | "unwrap"
    | "unwrap-more"
    | "reveal"
    | "present"
    | "all-open";

type HapticName =
    | "whisper"
    | "tick"
    | "lightTap"
    | "success"
    | "celebrate"
    | "sweep"
    | "goalMilestone"
    | "warning"
    | "destructive";
type SoundName =
    | "chaChing"
    | "softPop"
    | "chomp"
    | "success"
    | "tabPop"
    | "switchClick"
    | "orbPluck"
    | "cloudPuff"
    | "starTwinkle"
    | "keypadTap"
    | "keypadBackspace"
    | "snackHop"
    | "bubbyChirp"
    | "headPatCoo"
    | "noSpendStamp"
    | "questCheck"
    | "whisperOpen"
    | "whisperClose"
    | "switchOn"
    | "switchOff"
    | "saveChime"
    | "deleteThud"
    | "errorNudge"
    | "celebration"
    | "lowPop"
    | "highPop"
    | "hatchFanfare";

interface Cue {
    haptic?: HapticName;
    sound?: SoundName;
    react?: BubbyReaction;
}

const ROUTINE_CUES: Record<RoutineKind, Cue> = {
    open: { haptic: "whisper", sound: "whisperOpen" },
    close: { haptic: "whisper", sound: "whisperClose" },
    press: { haptic: "whisper" },
    refresh: { haptic: "lightTap", sound: "whisperOpen" },
    "switch-on": { haptic: "tick", sound: "switchOn" },
    "switch-off": { haptic: "tick", sound: "switchOff" },
    error: { haptic: "warning", sound: "errorNudge" },
    add: { haptic: "success", sound: "chaChing", react: "cheer" },
    edit: { haptic: "lightTap", sound: "softPop", react: "nod" },
    delete: { haptic: "destructive", sound: "deleteThud", react: "poof" },
    "no-spend": { haptic: "celebrate", sound: "noSpendStamp", react: "munch" },
    // A pretend treat from the collection: no food, just a munch
    snack: { haptic: "lightTap", sound: "chomp", react: "munch" },
    triage: { haptic: "lightTap", sound: "softPop", react: "nod" },
    pet: { haptic: "lightTap", sound: "bubbyChirp", react: "reunion" },
    pat: { haptic: "lightTap", sound: "headPatCoo", react: "pat" },
    "goal-deposit": {
        haptic: "goalMilestone",
        sound: "softPop",
        react: "cheer",
    },
    acknowledge: { sound: "softPop", react: "cheer" },
    fab: { haptic: "lightTap", sound: "orbPluck" },
    tab: { haptic: "tick", sound: "tabPop" },
    save: { haptic: "lightTap", sound: "saveChime" },
    chip: { haptic: "tick", sound: "switchClick" },
    cloud: { haptic: "tick", sound: "cloudPuff" },
    star: { haptic: "tick", sound: "starTwinkle" },
    keypad: { haptic: "tick", sound: "keypadTap" },
    backspace: { haptic: "tick", sound: "keypadBackspace" },
    "snack-hop": { haptic: "tick", sound: "snackHop" },
    // The welcome: each tap on the old Bubby pops higher, then a fanfare
    unwrap: { haptic: "tick", sound: "lowPop" },
    "unwrap-more": { haptic: "lightTap", sound: "highPop" },
    reveal: { haptic: "celebrate", sound: "hatchFanfare" },
    present: { haptic: "lightTap", sound: "questCheck" },
    "all-open": { haptic: "celebrate", sound: "celebration" },
};

interface MilestoneCue extends Cue {
    /** Big milestones get confetti and count towards the rate limit. */
    big: boolean;
}

const MILESTONE_CUES: Record<MilestoneKind, MilestoneCue> = {
    "inbox-zero": {
        haptic: "celebrate",
        sound: "celebration",
        react: "celebrate",
        big: true,
    },
    "full-belly": {
        haptic: "celebrate",
        sound: "success",
        react: "pat",
        big: false,
    },
    "weekly-treat": {
        haptic: "goalMilestone",
        sound: "success",
        react: "munch",
        big: false,
    },
    // Not big: it lands right after a sweep or bill-paid, which are, and the
    // big-celebration cooldown would swallow it
    "monthly-treat": {
        haptic: "goalMilestone",
        sound: "success",
        react: "munch",
        big: false,
    },
    "quest-done": {
        haptic: "success",
        sound: "questCheck",
        react: "cheer",
        big: false,
    },
    "body-change": {
        haptic: "celebrate",
        sound: "celebration",
        react: "celebrate",
        big: true,
    },
    reunion: {
        haptic: "celebrate",
        sound: "success",
        react: "reunion",
        big: false,
    },
    "goal-complete": {
        haptic: "goalMilestone",
        sound: "celebration",
        react: "celebrate",
        big: true,
    },
    sweep: {
        haptic: "sweep",
        sound: "chaChing",
        react: "celebrate",
        big: true,
    },
    "bill-paid": {
        haptic: "celebrate",
        sound: "success",
        react: "celebrate",
        big: true,
    },
    "honest-log": {
        haptic: "success",
        sound: "softPop",
        react: "cheer",
        big: false,
    },
};

export const BIG_CELEBRATION_COOLDOWN_MS = 8000;

let lastBigAt = -Infinity;
let lastMilestoneAt = -Infinity;
let lastErrorAt = -Infinity;

/** One failure can be reported twice (form and toast): play it once. */
const ERROR_REPEAT_MS = 400;

function now(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function prefersReducedMotion(): boolean {
    try {
        return (
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
    } catch {
        return false;
    }
}

function getVoiceIndex(memberId?: string): number {
    if (!memberId) return 0;
    let sum = 0;
    for (let i = 0; i < memberId.length; i++) {
        sum += memberId.charCodeAt(i);
    }
    return sum % 2;
}

const SOUND_DISPATCH: Record<SoundName, (memberId?: string) => void> = {
    chaChing: () => playChaChingSound(),
    softPop: () => playSoftPop(),
    chomp: () => playChomp(),
    success: () => playSuccessSound(),
    tabPop: () => playTabPop(),
    switchClick: () => playSwitchClick(),
    orbPluck: () => playOrbPluck(),
    cloudPuff: () => playCloudPuff(),
    starTwinkle: () => playStarTwinkle(),
    keypadTap: () => playKeypadTap(),
    keypadBackspace: () => playKeypadBackspace(),
    snackHop: () => playSnackHop(),
    bubbyChirp: (memberId) => playBubbyChirp(getVoiceIndex(memberId)),
    headPatCoo: (memberId) => playHeadPatCoo(getVoiceIndex(memberId)),
    noSpendStamp: () => playNoSpendStamp(),
    questCheck: () => playQuestCheck(),
    whisperOpen: () => playWhisperOpen(),
    whisperClose: () => playWhisperClose(),
    switchOn: () => playSwitchOn(),
    switchOff: () => playSwitchOff(),
    saveChime: () => playSaveChime(),
    deleteThud: () => playDeleteThud(),
    errorNudge: () => playErrorNudge(),
    celebration: () => playCelebration(),
    lowPop: () => playTabPop(0),
    highPop: () => playTabPop(2),
    hatchFanfare: () => playHatchFanfare(),
};

function playSound(name: SoundName | undefined, memberId?: string): void {
    if (!name) return;
    markSoundCue();
    try {
        SOUND_DISPATCH[name](memberId);
    } catch (err) {
        console.debug("Feedback sound skipped:", err);
    }
}

function playHaptic(name: HapticName | undefined): void {
    if (!name) return;
    try {
        haptics[name]();
    } catch (err) {
        console.debug("Feedback haptic skipped:", err);
    }
}

function react(kind: BubbyReaction | undefined, memberId?: string): void {
    if (!kind) return;
    emitAppEvent("bubby:react", memberId ? { kind, memberId } : { kind });
}

function runCue(cue: Cue, memberId?: string): void {
    playHaptic(cue.haptic);
    playSound(cue.sound, memberId);
    react(cue.react, memberId);
}

export type MilestoneResult = "milestone" | "degraded" | "duplicate";

export interface MilestoneOptions {
    /** Celebrate once per key, across reloads (e.g. `inbox-zero:2026-11-05:mem-1`). */
    dedupeKey?: string;
    /** Toast copy. Without a title only the cue and confetti play. */
    title?: string;
    subtitle?: string;
    primary?: MilestoneToastAction;
    /** Override the big/lite tier (e.g. banking surplus without confetti). */
    big?: boolean;
}

export function isRoutineKind(kind: string): kind is RoutineKind {
    return Object.hasOwn(ROUTINE_CUES, kind);
}

export const feedback = {
    /**
     * Everyday actions: subtle haptic, small sound, small Bubby reaction.
     * `memberId` aims Bubby's reaction at that member's penguin only.
     */
    routine(kind: RoutineKind, memberId?: string): void {
        if (kind === "error") {
            const t = now();
            if (t - lastErrorAt < ERROR_REPEAT_MS) return;
            lastErrorAt = t;
        }
        runCue(ROUTINE_CUES[kind], memberId);
    },

    /** Plays only the asked-for parts of a cue, never a Bubby reaction. */
    fill(
        kind: RoutineKind,
        parts: { sound: boolean; haptic: boolean },
    ): void {
        const cue = ROUTINE_CUES[kind];
        if (parts.haptic) playHaptic(cue.haptic);
        if (parts.sound) playSound(cue.sound);
    },

    /** Real milestones: chime, haptic, Bubby celebrate, optional confetti and toast. */
    milestone(
        kind: MilestoneKind,
        options: MilestoneOptions = {},
    ): MilestoneResult {
        if (options.dedupeKey && hasCelebrated(options.dedupeKey)) {
            return "duplicate";
        }
        if (options.dedupeKey) markCelebrated(options.dedupeKey);

        const cue = MILESTONE_CUES[kind];
        const big = options.big ?? cue.big;
        const t = now();
        const rateLimited = big && t - lastBigAt < BIG_CELEBRATION_COOLDOWN_MS;
        lastMilestoneAt = t;

        if (rateLimited) {
            // A second big moment within 8s plays as a routine cue
            runCue({ haptic: "lightTap", sound: "softPop", react: "cheer" });
        } else {
            if (big) lastBigAt = t;
            runCue(cue);
        }

        emitAppEvent("delight:milestone", {
            kind,
            confetti: big && !rateLimited && !prefersReducedMotion(),
            title: options.title,
            subtitle: options.subtitle,
            primary: options.primary,
        });

        return rateLimited ? "degraded" : "milestone";
    },

    react,

    /** True if any milestone played in the last `ms` (used to skip the greeting). */
    hadRecentMilestone(ms: number): boolean {
        return now() - lastMilestoneAt < ms;
    },
};

/** Test helper: reset the rate limiter. */
export function resetFeedbackState(): void {
    lastBigAt = -Infinity;
    lastMilestoneAt = -Infinity;
    lastErrorAt = -Infinity;
}
