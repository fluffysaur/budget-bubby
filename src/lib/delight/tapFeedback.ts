/**
 * Default feedback for every control, so no tap is silent. One listener on
 * the window reads what was tapped and plays the matching low rung of the
 * ladder: a whisper for opening and closing, a tap for tabs, chips and
 * switches. A control that plays its own cue keeps it: only the channel
 * (sound or haptic) it left empty is filled in.
 *
 * `data-feel="none"` silences a control or everything inside it;
 * `data-feel="<routine kind>"` picks another cue.
 */

import { cueCounts } from "./cueClock";
import { feedback, isRoutineKind, type RoutineKind } from "./feedback";

const CONTROLS = [
    "button",
    "a[href]",
    "summary",
    "select",
    'input[type="checkbox"]',
    'input[type="radio"]',
    ...[
        "button",
        "checkbox",
        "link",
        "menuitem",
        "option",
        "radio",
        "switch",
        "tab",
    ].map((role) => `[role="${role}"]`),
].join(",");

/** Names of controls that put something away. */
const CLOSES = /^(back|cancel|close|dismiss|done|got it|hide|not now|skip)\b/i;

/**
 * The cue for a tap on `target`, or null for none. Reads the state from
 * before the tap, so call it before the control's own handler runs.
 */
export function tapCueFor(target: EventTarget | null): RoutineKind | null {
    if (!(target instanceof Element)) return null;
    const el = target.closest<HTMLElement>(CONTROLS);
    if (!el || el.matches(":disabled")) return null;

    const attr = (name: string) => el.getAttribute(name);
    if (attr("aria-disabled") === "true" || attr("aria-busy") === "true") {
        return null;
    }

    const feel = el.closest<HTMLElement>("[data-feel]")?.dataset.feel;
    if (feel === "none") return null;
    if (feel && isRoutineKind(feel)) return feel;

    // The browser has already flipped a native checkbox by now
    if (el instanceof HTMLInputElement) {
        if (el.type === "radio") return "chip";
        return el.checked ? "switch-on" : "switch-off";
    }

    const role = attr("role");
    if (role === "switch" || role === "checkbox") {
        return attr("aria-checked") === "true" ? "switch-off" : "switch-on";
    }
    // Tapping the open tab or page changes nothing
    if (attr("aria-current") === "page") return null;
    if (role === "tab") {
        return attr("aria-selected") === "true" ? null : "tab";
    }
    if (role === "option" || role === "radio" || el.hasAttribute("aria-pressed")) {
        return "chip";
    }

    // The save itself makes the sound, once it goes through
    if (el instanceof HTMLButtonElement && el.type === "submit" && el.form) {
        return "press";
    }
    if (attr("aria-expanded") === "true") return "close";
    const name = (attr("aria-label") ?? el.textContent ?? "").trim();
    return CLOSES.test(name) ? "close" : "open";
}

/** Plays the default cue for a tap unless its handler plays one first. */
export function handleTap(target: EventTarget | null): void {
    const kind = tapCueFor(target);
    if (!kind) return;
    const before = cueCounts();
    // After every handler for this click has run
    setTimeout(() => {
        const after = cueCounts();
        feedback.fill(kind, {
            sound: after.sound === before.sound,
            haptic: after.haptic === before.haptic,
        });
    }, 0);
}

/** Starts listening. Returns a function that stops it. */
export function initTapFeedback(): () => void {
    // Capture phase: handlers further down may stop the click from bubbling
    const onClick = (event: MouseEvent) => {
        if (event.isTrusted) handleTap(event.target);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
}
