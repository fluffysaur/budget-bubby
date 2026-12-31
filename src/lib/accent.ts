/**
 * App Theme: the colour this phone uses for main buttons, selected states,
 * focus rings and the Home sky. Kept on the device only. Peony is the default
 * look, so it leaves the page without a `data-accent`.
 */

import { useSyncExternalStore } from "react";
import { isColourId, type ColourId } from "./personalColours";
import { startThemeTransition } from "./theme";

export const ACCENT_STORAGE_KEY = "budget_buddy_accent";
export const DEFAULT_ACCENT: ColourId = "peony";

const listeners = new Set<() => void>();
let current: ColourId | null = null;

export function readStoredAccent(): ColourId {
    try {
        const stored = localStorage.getItem(ACCENT_STORAGE_KEY);
        if (isColourId(stored)) return stored;
    } catch {
        // Storage unavailable in restricted environments
    }
    return DEFAULT_ACCENT;
}

function applyAccent(accent: ColourId): void {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (accent === DEFAULT_ACCENT) root.removeAttribute("data-accent");
    else root.setAttribute("data-accent", accent);
}

/** Apply the saved accent. Called once before the first render. */
export function initAccent(): void {
    current = readStoredAccent();
    applyAccent(current);
    listeners.forEach((notify) => notify());
}

export function getAccent(): ColourId {
    current ??= readStoredAccent();
    return current;
}

export function setAccent(accent: ColourId): void {
    if (accent === getAccent()) return;
    current = accent;
    startThemeTransition();
    applyAccent(accent);
    try {
        localStorage.setItem(ACCENT_STORAGE_KEY, accent);
    } catch {
        // Ignore storage write errors in restricted environments
    }
    listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function useAccent(): ColourId {
    return useSyncExternalStore(subscribe, getAccent, () => DEFAULT_ACCENT);
}
