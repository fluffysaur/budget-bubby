/**
 * Sound Effects Engine for Budget Bubby.
 * Provides resilient Web Audio synthesis for:
 * - Spend logging celebration ("cha-ching")
 * - Category budget nearing limit warning chime (80%)
 * - Category budget exceeded alert chime (100%+)
 * - Soft pop for routine taps (edit saved, triage, equip)
 * - Success chime for real milestones (stage up, inbox zero, couple day)
 *
 * Automatically unlocks AudioContext on first user interaction (touch, click, keydown)
 * to prevent autoplay restriction failures on iOS Safari & mobile browsers.
 */

import { z } from "zod";
import { markSoundCue } from "./delight/cueClock";
import { parseJson } from "./schemas/storage";
import { notifPrefsPeekSchema } from "./schemas/stores";

export const UI_TAP_SOUNDS_STORAGE_KEY = "bb_ui_tap_sounds_v1";

let sharedAudioCtx: AudioContext | null = null;
let isAudioUnlocked = false;
let tabPopStep = 0;

function jitter(freq: number, spread = 0.035): number {
    return freq * (1 + (Math.random() * 2 - 1) * spread);
}

interface ToneOptions {
    type?: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    gain: number;
    stopPadding?: number;
}

function scheduleTone(ctx: AudioContext, opts: ToneOptions): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type ?? "sine";
    osc.frequency.setValueAtTime(opts.startFreq, opts.startTime);
    if (opts.endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
            Math.max(1, opts.endFreq),
            opts.startTime + opts.duration,
        );
    }
    gain.gain.setValueAtTime(Math.max(0.0001, opts.gain), opts.startTime);
    gain.gain.exponentialRampToValueAtTime(
        0.001,
        opts.startTime + opts.duration,
    );
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + (opts.stopPadding ?? 0.01));
}

function getAudioContext(): AudioContext | null {
    markSoundCue();
    if (typeof window === "undefined") return null;
    // Stay silent under browser automation (Playwright e2e sets webdriver).
    if (navigator.webdriver) return null;
    const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
    if (!AudioContextClass) return null;

    if (!sharedAudioCtx) {
        try {
            sharedAudioCtx = new AudioContextClass();
        } catch (err) {
            console.debug("Failed to initialize AudioContext:", err);
            return null;
        }
    }

    if (sharedAudioCtx.state === "suspended") {
        sharedAudioCtx.resume().catch(() => {});
    }

    return sharedAudioCtx;
}

// Global user gesture listener to unlock audio on first interaction
export function initAudioUnlock(): void {
    if (typeof window === "undefined" || isAudioUnlocked) return;

    const unlock = () => {
        const ctx = getAudioContext();
        if (ctx) {
            if (ctx.state === "suspended") {
                ctx.resume().catch(() => {});
            }
            isAudioUnlocked = true;
        }
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
        window.removeEventListener("touchstart", unlock);
    };

    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
}

// Auto-run unlock listener on module evaluation
if (typeof window !== "undefined") {
    initAudioUnlock();
}

/**
 * Check if sound effects are enabled in user notification preferences.
 */
export function isSoundEffectsEnabled(): boolean {
    if (typeof window === "undefined" || !window.localStorage) return true;
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith("bb_notif_prefs_")) {
                const prefs = parseJson(
                    localStorage.getItem(key),
                    notifPrefsPeekSchema,
                    null,
                );
                if (typeof prefs?.sound_enabled === "boolean") {
                    return prefs.sound_enabled;
                }
            }
        }
    } catch {
        // fallback to enabled
    }
    return true;
}

/**
 * Read the device-local preference for subtle UI tap sounds (defaults to true).
 */
export function readUiTapSoundsPreference(): boolean {
    if (typeof window === "undefined" || !window.localStorage) return true;
    try {
        return parseJson(
            localStorage.getItem(UI_TAP_SOUNDS_STORAGE_KEY),
            z.boolean(),
            true,
        );
    } catch {
        return true;
    }
}

/**
 * Check whether UI tap sounds should play (requires master sound + device toggle).
 */
export function isUiTapSoundsEnabled(): boolean {
    if (!isSoundEffectsEnabled()) return false;
    return readUiTapSoundsPreference();
}

/**
 * Persist the device-local preference for subtle UI tap sounds.
 */
export function setUiTapSoundsEnabled(enabled: boolean): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
        localStorage.setItem(
            UI_TAP_SOUNDS_STORAGE_KEY,
            JSON.stringify(enabled),
        );
    } catch {
        // Storage may be unavailable or read-only.
    }
}

/**
 * Play warm kalimba ascending 4-note chord celebration.
 */
export function playChaChingSound(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        const notes = [
            { freq: 659.25, t: 0, dur: 0.24, gain: 0.14, type: "triangle" as const },
            { freq: 830.61, t: 0.055, dur: 0.26, gain: 0.14, type: "sine" as const },
            { freq: 987.77, t: 0.11, dur: 0.28, gain: 0.15, type: "triangle" as const },
            { freq: 1318.51, t: 0.165, dur: 0.42, gain: 0.17, type: "sine" as const },
        ];
        notes.forEach(({ freq, t, dur, gain, type }) => {
            scheduleTone(ctx, {
                type,
                startFreq: jitter(freq, 0.015),
                startTime: now + t,
                duration: dur,
                gain,
                stopPadding: 0.02,
            });
        });
    } catch (err) {
        console.debug("Audio playback skipped:", err);
    }
}

/**
 * Play budget warning chime (gentle two-tone ascending alert for nearing 80% limit).
 */
export function playBudgetWarningSound(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;

        // Tone 1: A4 (440 Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(440, now);
        gain1.gain.setValueAtTime(0.15, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.2);

        // Tone 2: C#5 (554.37 Hz)
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(554.37, now + 0.12);
        gain2.gain.setValueAtTime(0.18, now + 0.12);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.12);
        osc2.stop(now + 0.4);
    } catch (err) {
        console.debug("Audio warning skipped:", err);
    }
}

/**
 * Play budget exceeded alert (distinct descending alert for >= 100% cap).
 */
export function playBudgetExceededSound(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;

        // Tone 1: E5 (659.25 Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = "triangle";
        osc1.frequency.setValueAtTime(659.25, now);
        gain1.gain.setValueAtTime(0.2, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.22);

        // Tone 2: C5 (523.25 Hz)
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = "triangle";
        osc2.frequency.setValueAtTime(523.25, now + 0.16);
        gain2.gain.setValueAtTime(0.22, now + 0.16);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.16);
        osc2.stop(now + 0.45);
    } catch (err) {
        console.debug("Audio exceeded alert skipped:", err);
    }
}

/**
 * Play a warm triangle woodblock "pop" for routine feedback (~70ms, 1 oscillator).
 */
export function playSoftPop(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(660),
            endFreq: jitter(460),
            startTime: now,
            duration: 0.07,
            gain: 0.08,
            stopPadding: 0.01,
        });
    } catch (err) {
        console.debug("Soft pop skipped:", err);
    }
}

/**
 * Play a two-bite cozy "nom nom" chomp for Bubby eating a snack (~220ms).
 */
export function playChomp(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        [0, 0.12].forEach((offset, i) => {
            scheduleTone(ctx, {
                type: "triangle",
                startFreq: jitter(i === 0 ? 330 : 290),
                endFreq: jitter(170),
                startTime: now + offset,
                duration: 0.085,
                gain: 0.09,
                stopPadding: 0.015,
            });
        });
    } catch (err) {
        console.debug("Chomp skipped:", err);
    }
}

/**
 * Play the milestone success chime: a warm celesta/kalimba C6-E6-G6 arpeggio (3 oscillators).
 */
export function playSuccessSound(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        const notes = [1046.5, 1318.51, 1567.98];
        notes.forEach((freq, i) => {
            const start = now + i * 0.09;
            const dur = i === notes.length - 1 ? 0.24 : 0.16;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = i === notes.length - 1 ? "triangle" : "sine";
            osc.frequency.setValueAtTime(jitter(freq, 0.015), start);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.setValueAtTime(0.14, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + dur);
        });
    } catch (err) {
        console.debug("Success chime skipped:", err);
    }
}

const TAB_PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99];
const KEYPAD_PENTATONIC_HZ = [
    523.25, // 0
    587.33, // 1
    659.25, // 2
    783.99, // 3
    880.0, // 4
    1046.5, // 5
    1174.66, // 6
    1318.51, // 7
    1567.98, // 8
    659.25, // 9
];

/**
 * Play a warm woody pentatonic pop for bottom-tab switching.
 */
export function playTabPop(step?: number): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const index =
            step !== undefined
                ? Math.abs(Math.floor(step)) % TAB_PENTATONIC_HZ.length
                : tabPopStep++ % TAB_PENTATONIC_HZ.length;
        const baseFreq = TAB_PENTATONIC_HZ[index];
        const freq = jitter(baseFreq, 0.025);
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: freq,
            endFreq: freq * 0.85,
            startTime: ctx.currentTime,
            duration: 0.075,
            gain: 0.055,
            stopPadding: 0.01,
        });
    } catch (err) {
        console.debug("Tab pop skipped:", err);
    }
}

/**
 * Play a soft muted woodblock click for chips.
 */
export function playSwitchClick(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(420),
            endFreq: jitter(300),
            startTime: ctx.currentTime,
            duration: 0.04,
            gain: 0.045,
            stopPadding: 0.01,
        });
    } catch (err) {
        console.debug("Switch click skipped:", err);
    }
}

/**
 * Play a warm harp/kalimba double-pluck for the Peony `+` orb action.
 */
export function playOrbPluck(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(523.25, 0.02),
            startTime: now,
            duration: 0.14,
            gain: 0.085,
            stopPadding: 0.015,
        });
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(783.99, 0.02),
            startTime: now + 0.05,
            duration: 0.18,
            gain: 0.09,
            stopPadding: 0.02,
        });
    } catch (err) {
        console.debug("Orb pluck skipped:", err);
    }
}

/**
 * Play a soft airy downward puff when tapping background clouds.
 */
export function playCloudPuff(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(540),
            endFreq: jitter(360),
            startTime: ctx.currentTime,
            duration: 0.09,
            gain: 0.05,
            stopPadding: 0.01,
        });
    } catch (err) {
        console.debug("Cloud puff skipped:", err);
    }
}

/**
 * Play a delicate high sparkle when tapping night-sky stars.
 */
export function playStarTwinkle(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(1318.5, 0.02),
            endFreq: jitter(1567.98, 0.02),
            startTime: ctx.currentTime,
            duration: 0.11,
            gain: 0.06,
            stopPadding: 0.015,
        });
    } catch (err) {
        console.debug("Star twinkle skipped:", err);
    }
}

/**
 * Play a pentatonic kalimba key tap mapped from a keypad digit (0-9).
 */
export function playKeypadTap(digit?: number): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const index =
            digit !== undefined
                ? Math.abs(Math.floor(digit)) % KEYPAD_PENTATONIC_HZ.length
                : 0;
        const baseFreq = KEYPAD_PENTATONIC_HZ[index];
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(baseFreq, 0.025),
            startTime: ctx.currentTime,
            duration: 0.055,
            gain: 0.05,
            stopPadding: 0.01,
        });
    } catch (err) {
        console.debug("Keypad tap skipped:", err);
    }
}

/**
 * Play a softer lower wood tap for keypad backspace.
 */
export function playKeypadBackspace(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(340),
            endFreq: jitter(240),
            startTime: ctx.currentTime,
            duration: 0.05,
            gain: 0.045,
            stopPadding: 0.01,
        });
    } catch (err) {
        console.debug("Keypad backspace skipped:", err);
    }
}

/**
 * Play a cute upward boing when tossing a snack to Bubby.
 */
export function playSnackHop(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(380),
            endFreq: jitter(720),
            startTime: ctx.currentTime,
            duration: 0.11,
            gain: 0.08,
            stopPadding: 0.015,
        });
    } catch (err) {
        console.debug("Snack hop skipped:", err);
    }
}

/**
 * Play a varied 2-note expressive penguin chirp (odd voiceIndex sounds brighter).
 */
export function playBubbyChirp(voiceIndex?: number): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        const scale = voiceIndex && voiceIndex % 2 === 1 ? 1.12 : 1;
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(740 * scale, 0.03),
            endFreq: jitter(960 * scale, 0.03),
            startTime: now,
            duration: 0.065,
            gain: 0.08,
            stopPadding: 0.01,
        });
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(880 * scale, 0.03),
            endFreq: jitter(1180 * scale, 0.03),
            startTime: now + 0.075,
            duration: 0.08,
            gain: 0.085,
            stopPadding: 0.01,
        });
    } catch (err) {
        console.debug("Bubby chirp skipped:", err);
    }
}

/**
 * Play a warm ascending 3-note melodic coo for hold-to-pat (odd voiceIndex sounds brighter).
 */
export function playHeadPatCoo(voiceIndex?: number): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        const scale = voiceIndex && voiceIndex % 2 === 1 ? 1.12 : 1;
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, i) => {
            scheduleTone(ctx, {
                type: "sine",
                startFreq: jitter(freq * scale, 0.02),
                startTime: now + i * 0.075,
                duration: i === notes.length - 1 ? 0.18 : 0.12,
                gain: 0.075,
                stopPadding: 0.015,
            });
        });
    } catch (err) {
        console.debug("Head pat coo skipped:", err);
    }
}

/**
 * Play a warm woody stamp followed by a happy confirmation note for no-spend days.
 */
export function playNoSpendStamp(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(240),
            endFreq: jitter(130),
            startTime: now,
            duration: 0.07,
            gain: 0.12,
            stopPadding: 0.01,
        });
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(783.99, 0.02),
            endFreq: jitter(1046.5, 0.02),
            startTime: now + 0.075,
            duration: 0.18,
            gain: 0.11,
            stopPadding: 0.015,
        });
    } catch (err) {
        console.debug("No-spend stamp skipped:", err);
    }
}

/**
 * Play a crisp rising two-note check chime for completing a quest.
 */
export function playQuestCheck(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(880, 0.015),
            startTime: now,
            duration: 0.1,
            gain: 0.11,
            stopPadding: 0.01,
        });
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(1318.51, 0.015),
            startTime: now + 0.08,
            duration: 0.2,
            gain: 0.13,
            stopPadding: 0.015,
        });
    } catch (err) {
        console.debug("Quest check skipped:", err);
    }
}

/**
 * Play a barely-there upward breath for opening a row, card or sheet.
 */
export function playWhisperOpen(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(300, 0.025),
            endFreq: 370,
            startTime: now,
            duration: 0.035,
            gain: 0.028,
        });
    } catch (err) {
        console.debug("Whisper open skipped:", err);
    }
}

/**
 * Play a barely-there downward breath for closing or going back.
 */
export function playWhisperClose(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(330, 0.025),
            endFreq: 250,
            startTime: now,
            duration: 0.035,
            gain: 0.024,
        });
    } catch (err) {
        console.debug("Whisper close skipped:", err);
    }
}

/**
 * Play a small rising click for turning a switch on.
 */
export function playSwitchOn(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(380, 0.025),
            endFreq: 520,
            startTime: now,
            duration: 0.05,
            gain: 0.05,
        });
    } catch (err) {
        console.debug("Switch on skipped:", err);
    }
}

/**
 * Play a small falling click for turning a switch off.
 */
export function playSwitchOff(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(420, 0.025),
            endFreq: 280,
            startTime: now,
            duration: 0.05,
            gain: 0.045,
        });
    } catch (err) {
        console.debug("Switch off skipped:", err);
    }
}

/**
 * Play a warm rising two-note confirmation once a save goes through.
 */
export function playSaveChime(): void {
    if (!isUiTapSoundsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(392, 0.025),
            startTime: now,
            duration: 0.09,
            gain: 0.07,
        });
        scheduleTone(ctx, {
            type: "sine",
            startFreq: jitter(523.25, 0.025),
            startTime: now + 0.06,
            duration: 0.13,
            gain: 0.07,
        });
    } catch (err) {
        console.debug("Save chime skipped:", err);
    }
}

/**
 * Play a soft falling two-note thud for a delete.
 */
export function playDeleteThud(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(330, 0.025),
            endFreq: 300,
            startTime: now,
            duration: 0.1,
            gain: 0.07,
        });
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(247, 0.025),
            endFreq: 200,
            startTime: now + 0.08,
            duration: 0.15,
            gain: 0.07,
        });
    } catch (err) {
        console.debug("Delete thud skipped:", err);
    }
}

/**
 * Play a low two-note nudge when something failed or is blocked.
 */
export function playErrorNudge(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(294, 0.025),
            startTime: now,
            duration: 0.12,
            gain: 0.07,
        });
        scheduleTone(ctx, {
            type: "triangle",
            startFreq: jitter(277, 0.025),
            startTime: now + 0.11,
            duration: 0.2,
            gain: 0.07,
        });
    } catch (err) {
        console.debug("Error nudge skipped:", err);
    }
}

/**
 * Play the top of the ladder: a six-note kalimba run for a goal reached or an
 * empty inbox.
 */
export function playCelebration(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(
            (freq, i) => {
                scheduleTone(ctx, {
                    type: i % 2 ? "sine" : "triangle",
                    startFreq: jitter(freq, 0.015),
                    startTime: now + i * 0.085,
                    duration: 0.4,
                    gain: 0.13,
                    stopPadding: 0.02,
                });
            },
        );
    } catch (err) {
        console.debug("Celebration skipped:", err);
    }
}

/**
 * Play a crisp eggshell crack sound using short bandpass-filtered noise snaps
 * and a subtle hollow shell knock. Higher intensity adds extra crack snaps.
 */
export function playEggCrack(intensity: 1 | 2 | 3 = 1): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        const snapOffsets =
            intensity === 1
                ? [0]
                : intensity === 2
                  ? [0, 0.045]
                  : [0, 0.035, 0.075];

        snapOffsets.forEach((offset, idx) => {
            const start = now + offset;
            const dur = 0.035;
            const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
            const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                // Sharp front-loaded decay for a dry shell snap
                data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2);
            }

            const noise = ctx.createBufferSource();
            noise.buffer = buffer;

            const filter = ctx.createBiquadFilter();
            filter.type = "bandpass";
            filter.frequency.setValueAtTime(2600 + idx * 550, start);
            filter.Q.setValueAtTime(1.8, start);

            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.32 + intensity * 0.06, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            noise.start(start);
            noise.stop(start + dur);
        });

        // Subtle hollow shell "tok"
        const tok = ctx.createOscillator();
        const tokGain = ctx.createGain();
        tok.type = "triangle";
        tok.frequency.setValueAtTime(520 + intensity * 70, now);
        tok.frequency.exponentialRampToValueAtTime(240, now + 0.04);
        tokGain.gain.setValueAtTime(0.14, now);
        tokGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        tok.connect(tokGain);
        tokGain.connect(ctx.destination);
        tok.start(now);
        tok.stop(now + 0.05);
    } catch (err) {
        console.debug("Egg crack skipped:", err);
    }
}

/**
 * Play a cute, joyful celebration fanfare when Bubby hatches from its egg:
 * bright ascending C5-E5-G5-A5-C6 chime with a warm sparkly final chord.
 */
export function playHatchFanfare(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime + 0.09;
        const melody = [
            { freq: 523.25, t: 0.0, dur: 0.14, gain: 0.16 }, // C5
            { freq: 659.25, t: 0.09, dur: 0.14, gain: 0.17 }, // E5
            { freq: 783.99, t: 0.18, dur: 0.14, gain: 0.18 }, // G5
            { freq: 880.0, t: 0.27, dur: 0.15, gain: 0.18 }, // A5
            { freq: 1046.5, t: 0.37, dur: 0.48, gain: 0.22 }, // C6 (hero note)
        ];

        melody.forEach((n, i) => {
            const start = now + n.t;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = i === melody.length - 1 ? "triangle" : "sine";
            osc.frequency.setValueAtTime(n.freq, start);
            g.gain.setValueAtTime(0.0001, start);
            g.gain.linearRampToValueAtTime(n.gain, start + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, start + n.dur);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + n.dur + 0.02);
        });

        // Soft sparkly chord shimmer on the final C6
        [1318.51, 1567.98].forEach((freq) => {
            const start = now + 0.39;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, start);
            g.gain.setValueAtTime(0.0001, start);
            g.gain.linearRampToValueAtTime(0.09, start + 0.02);
            g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.48);
        });
    } catch (err) {
        console.debug("Hatch fanfare skipped:", err);
    }
}

/**
 * Play a crisp metallic double-clink when dropping a coin into a piggy bank.
 */
export function playCoinClinkSound(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const hits = [
            { freq: 1760, t: 0, dur: 0.14, gain: 0.14 },
            { freq: 2349.32, t: 0.06, dur: 0.22, gain: 0.18 },
        ];
        hits.forEach(({ freq, t, dur, gain }) => {
            const start = now + t;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, start);
            g.gain.setValueAtTime(0.0001, start);
            g.gain.linearRampToValueAtTime(gain, start + 0.006);
            g.gain.exponentialRampToValueAtTime(0.001, start + dur);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + dur + 0.02);
        });
    } catch (err) {
        console.debug("Coin clink skipped:", err);
    }
}

/**
 * Play a subtle ceramic crack sound for an early piggy smash (no fanfare).
 */
export function playPiggyCrackSound(): void {
    if (!isSoundEffectsEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const dur = 0.05;
        const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2);
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(2200, now);
        filter.Q.setValueAtTime(1.6, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + dur);

        const tok = ctx.createOscillator();
        const tokGain = ctx.createGain();
        tok.type = "triangle";
        tok.frequency.setValueAtTime(440, now);
        tok.frequency.exponentialRampToValueAtTime(190, now + 0.06);
        tokGain.gain.setValueAtTime(0.16, now);
        tokGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        tok.connect(tokGain);
        tokGain.connect(ctx.destination);
        tok.start(now);
        tok.stop(now + 0.08);
    } catch (err) {
        console.debug("Piggy crack skipped:", err);
    }
}

/**
 * Play ceramic smash + cheerful cascading coins fanfare when smashing a full piggy.
 */
export function playPiggySmashSound(): void {
    if (!isSoundEffectsEnabled()) return;
    playEggCrack(3);
    playHatchFanfare();
}
