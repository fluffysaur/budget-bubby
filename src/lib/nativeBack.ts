/**
 * Browser / PWA history helpers for coordinating native back navigation
 * across modals, drawers, tabs, and the Home back-button guard.
 */

const MODAL_ID_KEY = "__bubbyModalId";
const HOME_GUARD_KEY = "__bubbyHomeGuard";
const TAB_GUARD_KEY = "__bubbyTabGuard";

let modalHandledPopstate = false;
let modalHandledTimer: ReturnType<typeof setTimeout> | null = null;

let programmaticBackCount = 0;
let programmaticBackClearScheduled = false;
let programmaticBackFallbackTimer: ReturnType<typeof setTimeout> | null = null;
const openDialogs = new Set<string>();
/** Told to close, but still playing their exit. */
const closingDialogs = new Set<string>();
const pendingModalPops = new Map<string, ReturnType<typeof setTimeout>>();

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function getCurrentState(): Record<string, unknown> {
    if (typeof window === "undefined") return {};
    return isRecord(window.history.state) ? window.history.state : {};
}

export function isModalHistoryState(modalKey?: string): boolean {
    if (typeof window === "undefined") return false;
    const state = getCurrentState();
    const id = state[MODAL_ID_KEY];
    if (typeof id !== "string") return false;
    return modalKey ? id === modalKey : true;
}

export function pushModalHistoryState(modalKey: string): void {
    if (typeof window === "undefined") return;
    const pendingPop = pendingModalPops.get(modalKey);
    if (pendingPop) {
        clearTimeout(pendingPop);
        pendingModalPops.delete(modalKey);
    }
    if (isModalHistoryState(modalKey)) return;
    const base = getCurrentState();
    const currentId = base[MODAL_ID_KEY];
    // One dialog closing as another opens: take over its entry, as it can no
    // longer pop it from underneath.
    const replacesClosed =
        typeof currentId === "string" &&
        (closingDialogs.has(currentId) || !openDialogs.has(currentId)) &&
        programmaticBackCount === 0;
    window.history[replacesClosed ? "replaceState" : "pushState"](
        { ...base, [MODAL_ID_KEY]: modalKey },
        "",
        window.location.href,
    );
}

export function popModalHistoryState(modalKey: string): void {
    if (typeof window === "undefined") return;
    if (!isModalHistoryState(modalKey)) return;
    const existing = pendingModalPops.get(modalKey);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
        pendingModalPops.delete(modalKey);
        if (!isModalHistoryState(modalKey)) return;
        markProgrammaticBack();
        window.history.back();
    }, 0);
    pendingModalPops.set(modalKey, timer);
}

export function isHomeGuardState(): boolean {
    if (typeof window === "undefined") return false;
    return getCurrentState()[HOME_GUARD_KEY] === true;
}

export function pushHomeGuardState(): void {
    if (typeof window === "undefined") return;
    if (isHomeGuardState() || isModalHistoryState()) return;
    const base = getCurrentState();
    window.history.pushState(
        { ...base, [HOME_GUARD_KEY]: true },
        "",
        window.location.href,
    );
}

export function isTabGuardState(): boolean {
    if (typeof window === "undefined") return false;
    return getCurrentState()[TAB_GUARD_KEY] === true;
}

export function pushTabGuardState(): void {
    if (typeof window === "undefined") return;
    if (isTabGuardState() || isModalHistoryState()) return;
    const base = getCurrentState();
    window.history.pushState(
        { ...base, [TAB_GUARD_KEY]: true },
        "",
        window.location.href,
    );
}

/** Tracks an open dialog until the returned cleanup runs. */
export function registerOpenDialog(modalKey: string): () => void {
    openDialogs.add(modalKey);
    return () => {
        openDialogs.delete(modalKey);
        closingDialogs.delete(modalKey);
    };
}

/** Lets a dialog opening now take over this one's history entry. */
export function markDialogClosing(modalKey: string, isClosing: boolean): void {
    if (isClosing && openDialogs.has(modalKey)) closingDialogs.add(modalKey);
    else closingDialogs.delete(modalKey);
}

/**
 * Listeners that run before the dialog's own must check this: it has not yet
 * marked the `popstate` as handled, and Chromium keeps `window` listeners in
 * registration order even when one asks for the capture phase.
 */
export function isDialogOpen(): boolean {
    return openDialogs.size > 0;
}

/** Marks that the current `popstate` event was handled by an open modal. */
export function markModalHandledPopstate(): void {
    modalHandledPopstate = true;
    if (modalHandledTimer) clearTimeout(modalHandledTimer);
    modalHandledTimer = setTimeout(() => {
        modalHandledPopstate = false;
        modalHandledTimer = null;
    }, 0);
}

export function isModalHandledPopstate(): boolean {
    return modalHandledPopstate;
}

export function markProgrammaticBack(): void {
    programmaticBackCount += 1;
    if (programmaticBackFallbackTimer) {
        clearTimeout(programmaticBackFallbackTimer);
    }
    programmaticBackFallbackTimer = setTimeout(() => {
        programmaticBackCount = 0;
        programmaticBackFallbackTimer = null;
    }, 150);
}

/**
 * Returns true if the current `popstate` event was triggered by our own
 * `window.history.back()` call, and schedules a microtask to decrement the
 * counter once all synchronous `popstate` listeners have run.
 */
export function isProgrammaticBack(): boolean {
    if (programmaticBackCount <= 0) return false;
    if (!programmaticBackClearScheduled) {
        programmaticBackClearScheduled = true;
        queueMicrotask(() => {
            programmaticBackClearScheduled = false;
            programmaticBackCount = Math.max(0, programmaticBackCount - 1);
            if (programmaticBackCount === 0 && programmaticBackFallbackTimer) {
                clearTimeout(programmaticBackFallbackTimer);
                programmaticBackFallbackTimer = null;
            }
        });
    }
    return true;
}

export function resetNativeBackState(): void {
    modalHandledPopstate = false;
    if (modalHandledTimer) {
        clearTimeout(modalHandledTimer);
        modalHandledTimer = null;
    }
    openDialogs.clear();
    closingDialogs.clear();
    programmaticBackCount = 0;
    programmaticBackClearScheduled = false;
    if (programmaticBackFallbackTimer) {
        clearTimeout(programmaticBackFallbackTimer);
        programmaticBackFallbackTimer = null;
    }
    for (const timer of pendingModalPops.values()) {
        clearTimeout(timer);
    }
    pendingModalPops.clear();
}
