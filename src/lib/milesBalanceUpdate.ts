import type { BulkMilesBalanceUpdateItem, MilesPool } from "../types/finance";
import { buildAirlineOverview } from "./milesMath";

export interface BalanceUpdateGroups {
    /** Signed-in member's pools (or every pool when no member is known). */
    mine: MilesPool[];
    /** Everyone else's pools, shown in a collapsed group. */
    others: MilesPool[];
}

export interface BalanceDraft {
    balance: string;
    nextExpiryDate: string;
    expiringPoints: string;
}

export type BalanceUpdateResult =
    | { ok: true; updates: BulkMilesBalanceUpdateItem[] }
    | { ok: false; error: string };

function poolStampMs(pool: MilesPool): number {
    const stamp = pool.updated_at ?? pool.created_at;
    const ms = stamp ? Date.parse(stamp) : Number.NaN;
    // Pools never stamped count as the stalest.
    return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

/** Stalest first; ties keep their original order. */
export function sortPoolsStalestFirst(pools: MilesPool[]): MilesPool[] {
    return pools
        .map((pool, index) => ({ pool, index }))
        .sort(
            (a, b) =>
                poolStampMs(a.pool) - poolStampMs(b.pool) || a.index - b.index,
        )
        .map(({ pool }) => pool);
}

export function groupPoolsForUpdate(
    pools: MilesPool[],
    activeMemberId?: string,
): BalanceUpdateGroups {
    if (!activeMemberId) {
        return { mine: sortPoolsStalestFirst(pools), others: [] };
    }
    return {
        mine: sortPoolsStalestFirst(
            pools.filter((p) => p.owner_id === activeMemberId),
        ),
        others: sortPoolsStalestFirst(
            pools.filter((p) => p.owner_id !== activeMemberId),
        ),
    };
}

export function createBalanceDraft(pool: MilesPool): BalanceDraft {
    return {
        balance: String(pool.balance),
        nextExpiryDate: pool.next_expiry_date ?? "",
        expiringPoints:
            pool.expiring_points == null ? "" : String(pool.expiring_points),
    };
}

/** Accepts "12,500" or "12500"; returns null for blanks or invalid values. */
export function parseBalanceInput(raw: string): number | null {
    const cleaned = raw.replace(/[,\s]/g, "");
    if (cleaned === "") return null;
    const value = Number(cleaned);
    if (!Number.isFinite(value) || value < 0) return null;
    return value;
}

/**
 * Builds the bulk payload. Every pool in `mine` is sent (saving confirms it was
 * checked, which refreshes updated_at). Pools in `others` are sent only when the
 * user opened their group or edited one of them.
 */
export function buildBalanceUpdates(
    groups: BalanceUpdateGroups,
    drafts: Record<string, BalanceDraft>,
    options: { othersExpanded: boolean; touchedIds: ReadonlySet<string> },
): BalanceUpdateResult {
    const included = [
        ...groups.mine,
        ...groups.others.filter(
            (p) => options.othersExpanded || options.touchedIds.has(p.id),
        ),
    ];
    const updates: BulkMilesBalanceUpdateItem[] = [];
    for (const pool of included) {
        const draft = drafts[pool.id] ?? createBalanceDraft(pool);
        const balance = parseBalanceInput(draft.balance);
        if (balance === null) {
            return {
                ok: false,
                error: `Balance for ${pool.name} must be 0 or greater.`,
            };
        }
        if (pool.never_expires) {
            updates.push({
                id: pool.id,
                balance,
                next_expiry_date: null,
                expiring_points: null,
            });
            continue;
        }
        const expiringRaw = draft.expiringPoints.trim();
        const expiring =
            expiringRaw === "" ? null : parseBalanceInput(expiringRaw);
        if (expiringRaw !== "" && expiring === null) {
            return {
                ok: false,
                error: `Expiring amount for ${pool.name} must be 0 or greater.`,
            };
        }
        updates.push({
            id: pool.id,
            balance,
            next_expiry_date: draft.nextExpiryDate.trim() || null,
            expiring_points: expiring,
        });
    }
    return { ok: true, updates };
}

/** Typed-vs-saved change for the live "+2,400" hint; null when unparseable. */
export function getBalanceChange(
    pool: MilesPool,
    draftBalance: string,
): number | null {
    const next = parseBalanceInput(draftBalance);
    if (next === null) return null;
    return next - (Number(pool.balance) || 0);
}

/**
 * Change in the hero figure after a save. Null when the best airline itself
 * changed (comparing different airlines would mislead) or nothing moved.
 */
export function getBestAirlineDelta(
    before: MilesPool[],
    after: MilesPool[],
    airlineCodes: string[],
): { airlineCode: string; delta: number } | null {
    const prev = buildAirlineOverview(before, airlineCodes)[0];
    const next = buildAirlineOverview(after, airlineCodes)[0];
    if (!prev || !next || prev.airlineCode !== next.airlineCode) return null;
    const delta = next.totalMiles - prev.totalMiles;
    return delta === 0 ? null : { airlineCode: next.airlineCode, delta };
}
