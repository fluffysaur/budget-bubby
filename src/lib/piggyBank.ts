/**
 * Pure domain helpers and device-local preferences for Piggy Bank savings jars.
 */

import type { Perspective, PiggyBank, PiggyCoin } from "../types/finance";

export const COIN_PRESETS = [1, 5, 10] as const;

export const PINNED_PIGGY_STORAGE_KEY = "bb_piggy_pinned_v1";
export const FULL_SEEN_STORAGE_KEY = "bb_piggy_full_seen_v1";

function round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Sum of all coins deposited into a piggy, rounded to 2 decimals. */
export function piggyTotal(coins: readonly PiggyCoin[], piggyId: string): number {
    let sum = 0;
    for (const c of coins) {
        if (c.piggy_id === piggyId) {
            sum += Number(c.amount) || 0;
        }
    }
    return round2(sum);
}

export interface PiggyProgress {
    total: number;
    target: number;
    remaining: number;
    overflow: number;
    isFull: boolean;
    pct: number;
}

/** Compute progress, remaining amount, and overflow for a piggy. */
export function piggyProgress(total: number, target: number): PiggyProgress {
    const safeTotal = Math.max(0, round2(total));
    const safeTarget = Math.max(0, round2(target));
    const remaining = safeTarget > 0 ? round2(Math.max(0, safeTarget - safeTotal)) : 0;
    const overflow = safeTarget > 0 ? round2(Math.max(0, safeTotal - safeTarget)) : 0;
    const isFull = safeTarget > 0 && safeTotal >= safeTarget;
    const pct =
        safeTarget > 0 ? Math.min(100, Math.round((safeTotal / safeTarget) * 100)) : 0;
    return {
        total: safeTotal,
        target: safeTarget,
        remaining,
        overflow,
        isFull,
        pct,
    };
}

/** Personal piggies can only be modified/smashed by their owner; shared piggies by any member. */
export function canManagePiggy(
    piggy: Pick<PiggyBank, "owner_id">,
    currentMemberId: string | undefined | null,
): boolean {
    if (piggy.owner_id === null) return true;
    return Boolean(currentMemberId) && piggy.owner_id === currentMemberId;
}

/**
 * Find the coin that pushed a piggy from below target_amount to >= target_amount.
 * Returns null if the piggy has not reached its target.
 */
export function findFullCrossingCoin(
    piggy: Pick<PiggyBank, "id" | "target_amount">,
    coins: readonly PiggyCoin[],
): PiggyCoin | null {
    const target = Number(piggy.target_amount) || 0;
    if (target <= 0) return null;

    const matching = coins
        .filter((c) => c.piggy_id === piggy.id)
        .slice()
        .sort((a, b) => {
            if (a.created_at !== b.created_at) {
                return a.created_at < b.created_at ? -1 : 1;
            }
            return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
        });

    let running = 0;
    for (const coin of matching) {
        const prev = running;
        running = round2(running + (Number(coin.amount) || 0));
        if (prev < target && running >= target) {
            return coin;
        }
    }
    return null;
}

export function isPiggyVisibleForPerspective(
    piggy: Pick<PiggyBank, "owner_id">,
    perspective: Perspective,
    activeMemberId?: string | null,
): boolean {
    if (perspective === "household") return true;
    if (!activeMemberId) return false;
    return piggy.owner_id === null || piggy.owner_id === activeMemberId;
}

export function filterPiggiesForPerspective(
    piggies: readonly PiggyBank[],
    perspective: Perspective,
    activeMemberId?: string | null,
): PiggyBank[] {
    if (perspective === "household") return [...piggies];
    return piggies.filter((p) =>
        isPiggyVisibleForPerspective(p, perspective, activeMemberId),
    );
}

/**
 * Pick which active piggy to feature on the Home card:
 * 1) Device-pinned active piggy (if still active)
 * 2) First active piggy the current member can manage
 * 3) First active piggy overall
 */
export function pickHomePiggy(
    piggies: readonly PiggyBank[],
    pinnedId: string | null | undefined,
    currentMemberId: string | undefined | null,
): PiggyBank | null {
    const active = piggies.filter((p) => !p.smashed_at);
    if (active.length === 0) return null;
    if (pinnedId) {
        const pinned = active.find((p) => p.id === pinnedId);
        if (pinned) return pinned;
    }
    const manageable = active.find((p) => canManagePiggy(p, currentMemberId));
    return manageable ?? active[0];
}

export function readPinnedPiggyId(): string | null {
    if (typeof window === "undefined" || !window.localStorage) return null;
    try {
        return window.localStorage.getItem(PINNED_PIGGY_STORAGE_KEY);
    } catch {
        return null;
    }
}

export function writePinnedPiggyId(id: string | null): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
        if (id) {
            window.localStorage.setItem(PINNED_PIGGY_STORAGE_KEY, id);
        } else {
            window.localStorage.removeItem(PINNED_PIGGY_STORAGE_KEY);
        }
    } catch {
        // Ignore storage errors (private browsing / quota)
    }
}

function readSeenSet(): string[] {
    if (typeof window === "undefined" || !window.localStorage) return [];
    try {
        const raw = window.localStorage.getItem(FULL_SEEN_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed)
            ? parsed.filter((x): x is string => typeof x === "string")
            : [];
    } catch {
        return [];
    }
}

export function hasSeenFullCelebration(piggyId: string): boolean {
    return readSeenSet().includes(piggyId);
}

export function markFullCelebrationSeen(piggyId: string): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
        const current = readSeenSet();
        if (current.includes(piggyId)) return;
        const next = [...current.slice(-49), piggyId];
        window.localStorage.setItem(FULL_SEEN_STORAGE_KEY, JSON.stringify(next));
    } catch {
        // Ignore storage errors
    }
}
