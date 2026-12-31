/**
 * Haptic Feedback Engine for Budget Bubby.
 * Vibration patterns, from smallest to strongest:
 * - Open, close, press (whisper)
 * - Tabs, chips, switches, keypad (tick)
 * - Save, edit, Quick Add, pull-to-refresh (lightTap)
 * - Expense logged (success), goal deposit (goalMilestone)
 * - No-spend check-in, full belly (celebrate), surplus sweep (sweep)
 * - Delete (destructive), form errors and 80% of a cap (warning), over a cap (alert)
 *
 * iOS Safari has no navigator.vibrate, so every call is a no-op on iPhones and
 * the visual and audio cues carry the feedback there.
 *
 * Checks device capability, user settings (`bb_notif_prefs_`),
 * and respects system 'prefers-reduced-motion'.
 */

import { markHapticCue } from "./delight/cueClock";
import { parseJson } from "./schemas/storage";
import { notifPrefsPeekSchema } from "./schemas/stores";

export type HapticPattern = number | number[] | readonly number[];

/** Weakest to strongest: whisper, tap, action, reward, celebration, careful. */
export const HAPTIC_PATTERNS = {
    whisper: 6,
    tick: 10,
    lightTap: 18,
    success: [25, 40, 30],
    celebrate: [30, 45, 50, 45, 70],
    sweep: [35, 50, 65],
    goalMilestone: [30, 40, 50],
    warning: [35, 45, 35],
    alert: [65, 45, 65],
    destructive: [35, 45, 35],
} as const;

/**
 * Check if the current browser and platform support navigator.vibrate.
 */
export function isHapticsSupported(): boolean {
    return (
        typeof window !== "undefined" &&
        "navigator" in window &&
        typeof navigator.vibrate === "function"
    );
}

/**
 * Check if haptic feedback is allowed according to user preferences
 * and system accessibility settings (prefers-reduced-motion).
 */
export function isHapticsEnabled(): boolean {
    if (typeof window === "undefined") return false;

    // Respect system accessibility setting for reduced motion
    try {
        if (
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
            return false;
        }
    } catch {
        // Ignore matchMedia evaluation failures in test or restricted environments
    }

    // Check saved notification & feedback preferences in localStorage
    if (!window.localStorage) return true;
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith("bb_notif_prefs_")) {
                const prefs = parseJson(
                    localStorage.getItem(key),
                    notifPrefsPeekSchema,
                    null,
                );
                if (typeof prefs?.haptics_enabled === "boolean") {
                    return prefs.haptics_enabled;
                }
            }
        }
    } catch {
        // Fallback to enabled
    }

    return true;
}

/**
 * Triggers a vibration pattern if supported and enabled.
 * Returns true if vibration was accepted, false otherwise.
 */
export function triggerHaptic(pattern: HapticPattern): boolean {
    markHapticCue();
    if (!isHapticsSupported() || !isHapticsEnabled()) return false;
    try {
        return navigator.vibrate(pattern as number | number[]);
    } catch (err) {
        console.debug("Haptic feedback skipped:", err);
        return false;
    }
}

/**
 * High-level semantic haptic triggers for Budget Bubby.
 */
export const haptics = {
    whisper: () => triggerHaptic(HAPTIC_PATTERNS.whisper),
    tick: () => triggerHaptic(HAPTIC_PATTERNS.tick),
    lightTap: () => triggerHaptic(HAPTIC_PATTERNS.lightTap),
    success: () => triggerHaptic(HAPTIC_PATTERNS.success),
    celebrate: () => triggerHaptic(HAPTIC_PATTERNS.celebrate),
    sweep: () => triggerHaptic(HAPTIC_PATTERNS.sweep),
    goalMilestone: () => triggerHaptic(HAPTIC_PATTERNS.goalMilestone),
    warning: () => triggerHaptic(HAPTIC_PATTERNS.warning),
    alert: () => triggerHaptic(HAPTIC_PATTERNS.alert),
    destructive: () => triggerHaptic(HAPTIC_PATTERNS.destructive),
    trigger: triggerHaptic,
    isSupported: isHapticsSupported,
    isEnabled: isHapticsEnabled,
};
