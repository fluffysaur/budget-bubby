/**
 * Typed app-wide events over `window` CustomEvents.
 *
 * Same mechanism as the existing `expenseAdded` / `openQuickAdd` events, so a
 * plain `window.dispatchEvent(new CustomEvent("inbox:cleared", { detail }))`
 * is picked up by the same listeners. Prefer the typed helpers below.
 *
 * The inbox events follow docs/plans/capture-inbox.md §10.2. `emitLoggingEvent`
 * and `onLoggingEvent` are aliases with the names that plan uses.
 */

import type { Expense } from "../types/finance";
import type { SetAsideTarget } from "./openSetAside";

/**
 * Transient Bubby reactions. Feedback reactions are ≤400ms; the idle and
 * mascot moments (tilt, waddle, yawn) run about a second.
 */
export type BubbyReaction =
    | "cheer"
    | "nod"
    | "poof"
    | "wave"
    | "munch"
    | "pat"
    | "reunion"
    | "celebrate"
    | "tilt"
    | "waddle"
    | "yawn";

export type ExpenseAddedSource =
    | "form"
    | "bulk"
    | "inbox"
    | "fast-log"
    | "set-aside";

/** `expenseAdded` detail: the created expense, plus where it came from. */
export type ExpenseAddedDetail = Expense & { source?: ExpenseAddedSource };

export type MilestoneKind =
    | "inbox-zero"
    | "full-belly"
    | "weekly-treat"
    | "monthly-treat"
    | "quest-done"
    | "body-change"
    | "reunion"
    | "goal-complete"
    | "sweep"
    | "bill-paid"
    | "honest-log";

export interface MilestoneToastAction {
    label: string;
    /** App event to dispatch when tapped (keeps toasts serialisable). */
    event?: "bubby:open-sheet";
}

export interface MilestoneDetail {
    kind: MilestoneKind;
    /** Full-screen confetti (already false under reduced motion or rate limit). */
    confetti: boolean;
    title?: string;
    subtitle?: string;
    primary?: MilestoneToastAction;
}

export interface ErrorToastDetail {
    title: string;
    subtitle?: string;
}

export interface NoticeToastDetail {
    title: string;
    subtitle?: string;
}

export interface AppEventMap {
    expenseAdded: ExpenseAddedDetail;
    /** A reaction for one member's penguin, or every penguin if no memberId. */
    "bubby:react": { kind: BubbyReaction; memberId?: string };
    "bubby:open-sheet": Record<string, never>;
    /** Open the My Bubby and App Theme colour sheet. */
    "colours:open": Record<string, never>;
    /** Open the What's New page with every past update. */
    "whats-new:open": Record<string, never>;
    /** Open the Inbox ("To sort") sheet globally over the current page. */
    "inbox:open": Record<string, never>;
    /** The Inbox sheet was closed. */
    "inbox:closed": Record<string, never>;
    /** Open the sheet for one set-aside item. */
    "setAside:open": SetAsideTarget;
    /** Open the Last Week recap sheet on Home (needs a recap week to exist). */
    "home:open-recap": Record<string, never>;
    /** Open the onboarding guide modal on demand. */
    "onboarding:open": Record<string, never>;
    /** Local onboarding state (guide seen, starter tasks, egg hatch) changed. */
    "onboarding:changed": Record<string, never>;
    /** Local Bubby state (petting, exercise, snacks) changed on this device. */
    "bubby:store-changed": Record<string, never>;
    "delight:milestone": MilestoneDetail;
    /** Celebration toasts wait while held, so they don't cover a sheet's Undo. */
    "delight:hold": { held: boolean };
    /** Surface a failed save, delete, or background load to the user. */
    "app:error": ErrorToastDetail;
    /** A short, neutral heads-up (e.g. a spend moved off a goal). */
    "app:notice": NoticeToastDetail;
    "inbox:items-arrived": { newCount: number; pendingCount: number };
    "inbox:item-confirmed": {
        itemId: string;
        expenseId: string;
        amountSgd: number;
        categoryId: string | null;
        usedSuggestion: boolean;
        via: "swipe" | "button" | "batch" | "edit";
        remaining: number;
    };
    "inbox:item-discarded": {
        itemId: string;
        reason: "discarded" | "duplicate";
        remaining: number;
    };
    "inbox:cleared": { clearedCount: number; durationMs: number; date: string };
    "day:logged": {
        memberId: string;
        date: string;
        source: "expense" | "inbox" | "no_spend";
        firstForDate: boolean;
    };
}

export type AppEventType = keyof AppEventMap;

export function emitAppEvent<K extends AppEventType>(
    type: K,
    detail: AppEventMap[K],
): void {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent(type, { detail }));
}

/** Subscribe to an app event. Returns an unsubscribe function. */
export function onAppEvent<K extends AppEventType>(
    type: K,
    handler: (detail: AppEventMap[K]) => void,
): () => void {
    if (typeof window === "undefined") return () => {};
    const listener = (e: Event) => {
        handler((e as CustomEvent<AppEventMap[K]>).detail);
    };
    window.addEventListener(type, listener);
    return () => window.removeEventListener(type, listener);
}

/** Aliases with the names used in docs/plans/capture-inbox.md. */
export const emitLoggingEvent = emitAppEvent;
export const onLoggingEvent = onAppEvent;

// A recap request made while Home is not mounted (the quest navigates there
// first). Home's alerts carousel consumes it on mount.
let pendingHomeRecap = false;

/** Ask Home to open the Last Week recap, now or as soon as it mounts. */
export function requestHomeRecap(): void {
    pendingHomeRecap = true;
    emitAppEvent("home:open-recap", {});
}

/** Marks the request handled (the carousel opened or ignored it). */
export function clearHomeRecapRequest(): void {
    pendingHomeRecap = false;
}

/** Whether a recap request is waiting for Home to mount. */
export function hasPendingHomeRecap(): boolean {
    return pendingHomeRecap;
}
