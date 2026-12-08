import type {
    MilesConversionRule,
    MilesGoal,
    MilesPool,
    Perspective,
} from "../types/finance";

export interface PoolConversionResult {
    canTransfer: boolean;
    rule: MilesConversionRule | null;
    convertiblePoints: number;
    convertibleMiles: number;
    orphanPoints: number;
    pointsToNextBlock: number;
    feeSgd: number;
    blocks: number;
}

export interface AirlineConversionSummary {
    targetAirline: string;
    convertibleMiles: number;
    directAirlineMiles: number;
    bankConvertibleMiles: number;
    orphanPoints: number;
    totalFeeSgd: number;
    eligiblePoolCount: number;
    ineligiblePoolCount: number;
}

export interface TransferStepOptions {
    minPoints: number;
    maxPoints: number;
    stepPoints: number;
    pointsPerMile: number;
    feeSgd: number;
    validPointValues: number[];
}

export type ExpiryStatus =
    | "never"
    | "expired"
    | "expiring_soon"
    | "ok"
    | "none";

export interface PoolExpiryInfo {
    status: ExpiryStatus;
    daysUntilExpiry: number | null;
}

export interface MilesGoalProgress {
    currentMiles: number;
    targetMiles: number;
    remainingMiles: number;
    percentage: number;
    isAchieved: boolean;
    /** Miles already sitting in the airline program. */
    directMiles: number;
    /** Miles reachable by transferring whole blocks from bank pools. */
    bankConvertibleMiles: number;
}

export interface AirlineOwnerShare {
    ownerId: string;
    miles: number;
}

export interface AirlineOverviewRow {
    airlineCode: string;
    /** Combined convertible miles across owners (never bookable as one pot). */
    totalMiles: number;
    directMiles: number;
    bankConvertibleMiles: number;
    orphanPoints: number;
    totalFeeSgd: number;
    /** Pools that hold or can transfer into this airline. */
    poolIds: string[];
    /** Per-owner convertible miles, sorted descending, zero shares omitted. */
    byOwner: AirlineOwnerShare[];
}

export interface PoolPrimaryConversion {
    airlineCode: string;
    result: PoolConversionResult;
    /** 0-1 progress from the last whole block toward the next one. */
    blockProgress: number;
}

export interface SoonestExpiry {
    pool: MilesPool;
    daysUntilExpiry: number;
    status: "expired" | "expiring_soon";
}

export interface BalanceFreshness {
    oldestUpdatedAt: string;
    daysAgo: number;
    isStale: boolean;
}

const EXPIRY_WARNING_DAYS = 90;
export const STALE_BALANCE_DAYS = 30;
const MS_PER_DAY = 86_400_000;

export function formatMilesCount(value: number): string {
    if (!Number.isFinite(value)) return "0";
    return Math.round(value).toLocaleString("en-SG");
}

export function getLocalTodayIso(now: Date = new Date()): string {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function parseIsoDayUtc(isoDate: string): number | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return Date.UTC(year, month - 1, day);
}

/**
 * Computes whole-block conversion math for a single pool against a target airline.
 * Never merges balances across pools or partners before applying block rules.
 */
export function calculatePoolConversion(
    pool: MilesPool,
    targetAirline: string,
): PoolConversionResult {
    const balance = Math.max(0, Number(pool.balance) || 0);

    if (pool.kind === "airline") {
        const matches = pool.airline_code === targetAirline;
        const miles = matches ? Math.floor(balance) : 0;
        return {
            canTransfer: matches,
            rule: null,
            convertiblePoints: miles,
            convertibleMiles: miles,
            orphanPoints: 0,
            pointsToNextBlock: 0,
            feeSgd: 0,
            blocks: 0,
        };
    }

    const rule =
        pool.conversion_rules.find((r) => r.airline_code === targetAirline) ??
        null;

    if (!rule || rule.points_per_mile <= 0) {
        return {
            canTransfer: false,
            rule: null,
            convertiblePoints: 0,
            convertibleMiles: 0,
            orphanPoints: balance,
            pointsToNextBlock: 0,
            feeSgd: 0,
            blocks: 0,
        };
    }

    const minBlock = Math.max(1, rule.min_block_points);
    const step = Math.max(1, rule.step_points);

    if (balance < minBlock) {
        return {
            canTransfer: true,
            rule,
            convertiblePoints: 0,
            convertibleMiles: 0,
            orphanPoints: balance,
            pointsToNextBlock: minBlock - balance,
            feeSgd: 0,
            blocks: 0,
        };
    }

    const extraSteps = Math.floor((balance - minBlock) / step);
    const convertiblePoints = minBlock + extraSteps * step;
    const convertibleMiles = Math.floor(
        convertiblePoints / rule.points_per_mile,
    );
    const orphanPoints = balance - convertiblePoints;
    const pointsToNextBlock = orphanPoints === 0 ? step : step - orphanPoints;

    return {
        canTransfer: true,
        rule,
        convertiblePoints,
        convertibleMiles,
        orphanPoints,
        pointsToNextBlock,
        feeSgd: convertiblePoints > 0 ? Math.max(0, rule.fee_sgd) : 0,
        blocks: 1 + extraSteps,
    };
}

/**
 * Sums per-pool convertible miles without pooling bank points across partners or banks.
 */
export function calculateAirlineSummary(
    pools: MilesPool[],
    targetAirline: string,
): AirlineConversionSummary {
    let directAirlineMiles = 0;
    let bankConvertibleMiles = 0;
    let orphanPoints = 0;
    let totalFeeSgd = 0;
    let eligiblePoolCount = 0;
    let ineligiblePoolCount = 0;

    for (const pool of pools) {
        const result = calculatePoolConversion(pool, targetAirline);
        if (pool.kind === "airline") {
            if (result.canTransfer) {
                directAirlineMiles += result.convertibleMiles;
                eligiblePoolCount += 1;
            }
            continue;
        }

        if (!result.canTransfer) {
            ineligiblePoolCount += 1;
            continue;
        }

        eligiblePoolCount += 1;
        bankConvertibleMiles += result.convertibleMiles;
        orphanPoints += result.orphanPoints;
        totalFeeSgd += result.feeSgd;
    }

    return {
        targetAirline,
        convertibleMiles: directAirlineMiles + bankConvertibleMiles,
        directAirlineMiles,
        bankConvertibleMiles,
        orphanPoints,
        totalFeeSgd,
        eligiblePoolCount,
        ineligiblePoolCount,
    };
}

export function getValidTransferOptions(
    pool: MilesPool,
    targetAirline: string,
): TransferStepOptions | null {
    if (pool.kind !== "bank_points") return null;
    const conv = calculatePoolConversion(pool, targetAirline);
    if (!conv.canTransfer || !conv.rule || conv.convertiblePoints <= 0) {
        return null;
    }

    const minPoints = Math.max(1, conv.rule.min_block_points);
    const stepPoints = Math.max(1, conv.rule.step_points);
    const maxPoints = conv.convertiblePoints;
    const validPointValues: number[] = [];

    for (let pts = minPoints; pts <= maxPoints; pts += stepPoints) {
        validPointValues.push(pts);
    }

    return {
        minPoints,
        maxPoints,
        stepPoints,
        pointsPerMile: conv.rule.points_per_mile,
        feeSgd: Math.max(0, conv.rule.fee_sgd),
        validPointValues,
    };
}

export function isValidTransferBlock(
    points: number,
    rule: MilesConversionRule,
    balance: number,
): boolean {
    if (!Number.isFinite(points) || points <= 0) return false;
    if (points > balance) return false;
    const minBlock = Math.max(1, rule.min_block_points);
    const step = Math.max(1, rule.step_points);
    if (points < minBlock) return false;
    return (points - minBlock) % step === 0;
}

export function calculateMilesFromPoints(
    points: number,
    pointsPerMile: number,
): number {
    if (points <= 0 || pointsPerMile <= 0) return 0;
    return Math.floor(points / pointsPerMile);
}

export function getExpiryStatus(
    pool: Pick<MilesPool, "never_expires" | "next_expiry_date">,
    todayIso: string = getLocalTodayIso(),
): PoolExpiryInfo {
    if (pool.never_expires) {
        return { status: "never", daysUntilExpiry: null };
    }
    if (!pool.next_expiry_date) {
        return { status: "none", daysUntilExpiry: null };
    }
    const todayMs = parseIsoDayUtc(todayIso);
    const expiryMs = parseIsoDayUtc(pool.next_expiry_date);
    if (todayMs === null || expiryMs === null) {
        return { status: "none", daysUntilExpiry: null };
    }
    const daysUntilExpiry = Math.floor((expiryMs - todayMs) / MS_PER_DAY);
    if (daysUntilExpiry < 0) {
        return { status: "expired", daysUntilExpiry };
    }
    if (daysUntilExpiry <= EXPIRY_WARNING_DAYS) {
        return { status: "expiring_soon", daysUntilExpiry };
    }
    return { status: "ok", daysUntilExpiry };
}

export function filterPoolsForPerspective(
    pools: MilesPool[],
    perspective: Perspective,
    activeMemberId?: string,
): MilesPool[] {
    if (perspective === "household") {
        return pools;
    }
    if (!activeMemberId) {
        return [];
    }
    return pools.filter((p) => p.owner_id === activeMemberId);
}

export function filterMilesGoalsForPerspective(
    goals: MilesGoal[],
    perspective: Perspective,
    activeMemberId?: string,
): MilesGoal[] {
    if (perspective === "household") {
        return goals;
    }
    if (!activeMemberId) {
        return [];
    }
    return goals.filter(
        (g) => g.owner_id === activeMemberId || g.owner_id == null,
    );
}

export function calculateMilesGoalProgress(
    goal: Pick<MilesGoal, "owner_id" | "target_airline" | "target_miles">,
    allPools: MilesPool[],
): MilesGoalProgress {
    const scopedPools = goal.owner_id
        ? allPools.filter((p) => p.owner_id === goal.owner_id)
        : allPools;
    const summary = calculateAirlineSummary(scopedPools, goal.target_airline);
    const currentMiles = summary.convertibleMiles;
    const targetMiles = Math.max(1, Number(goal.target_miles) || 0);
    const remainingMiles = Math.max(0, targetMiles - currentMiles);
    const percentage = Math.min(
        100,
        Math.round((currentMiles / targetMiles) * 100),
    );
    return {
        currentMiles,
        targetMiles,
        remainingMiles,
        percentage,
        isAchieved: currentMiles >= targetMiles,
        directMiles: summary.directAirlineMiles,
        bankConvertibleMiles: summary.bankConvertibleMiles,
    };
}

function isPoolReachableFor(pool: MilesPool, airlineCode: string): boolean {
    if (pool.kind === "airline") return pool.airline_code === airlineCode;
    return pool.conversion_rules.some(
        (r) => r.airline_code === airlineCode && r.points_per_mile > 0,
    );
}

/**
 * One row per airline the given pools hold or can transfer into, sorted by
 * combined convertible miles. Owners are summarised separately because miles
 * never pool across household members.
 */
export function buildAirlineOverview(
    pools: MilesPool[],
    airlineCodes: string[],
): AirlineOverviewRow[] {
    const rows: AirlineOverviewRow[] = [];
    for (const airlineCode of airlineCodes) {
        const reachable = pools.filter((p) => isPoolReachableFor(p, airlineCode));
        if (reachable.length === 0) continue;

        const summary = calculateAirlineSummary(reachable, airlineCode);
        const ownerIds = Array.from(new Set(reachable.map((p) => p.owner_id)));
        const byOwner = ownerIds
            .map((ownerId) => ({
                ownerId,
                miles: calculateAirlineSummary(
                    reachable.filter((p) => p.owner_id === ownerId),
                    airlineCode,
                ).convertibleMiles,
            }))
            .filter((s) => s.miles > 0)
            .sort((a, b) => b.miles - a.miles);

        rows.push({
            airlineCode,
            totalMiles: summary.convertibleMiles,
            directMiles: summary.directAirlineMiles,
            bankConvertibleMiles: summary.bankConvertibleMiles,
            orphanPoints: summary.orphanPoints,
            totalFeeSgd: summary.totalFeeSgd,
            poolIds: reachable.map((p) => p.id),
            byOwner,
        });
    }
    // Stable sort keeps preset order for ties.
    return rows.sort((a, b) => b.totalMiles - a.totalMiles);
}

/**
 * The conversion a pool card should headline: its own airline for airline pools,
 * otherwise the rule yielding the most miles (first rule on ties or zero).
 */
export function getPoolPrimaryConversion(
    pool: MilesPool,
): PoolPrimaryConversion | null {
    const codes =
        pool.kind === "airline"
            ? pool.airline_code
                ? [pool.airline_code]
                : []
            : pool.conversion_rules
                  .filter((r) => r.points_per_mile > 0)
                  .map((r) => r.airline_code);
    let best: PoolPrimaryConversion | null = null;
    for (const airlineCode of codes) {
        const result = calculatePoolConversion(pool, airlineCode);
        if (!result.canTransfer) continue;
        if (best && result.convertibleMiles <= best.result.convertibleMiles) {
            continue;
        }
        const blockSize = result.orphanPoints + result.pointsToNextBlock;
        const blockProgress =
            pool.kind === "airline" || blockSize <= 0
                ? 0
                : Math.min(1, result.orphanPoints / blockSize);
        best = { airlineCode, result, blockProgress };
    }
    return best;
}

/** Soonest expired or expiring-soon pool with a positive balance, if any. */
export function getSoonestExpiry(
    pools: MilesPool[],
    todayIso: string = getLocalTodayIso(),
): SoonestExpiry | null {
    let soonest: SoonestExpiry | null = null;
    for (const pool of pools) {
        if (!(Number(pool.balance) > 0)) continue;
        const info = getExpiryStatus(pool, todayIso);
        if (
            (info.status !== "expired" && info.status !== "expiring_soon") ||
            info.daysUntilExpiry === null
        ) {
            continue;
        }
        if (!soonest || info.daysUntilExpiry < soonest.daysUntilExpiry) {
            soonest = {
                pool,
                daysUntilExpiry: info.daysUntilExpiry,
                status: info.status,
            };
        }
    }
    return soonest;
}

/** Age of the stalest pool balance, based on each pool's updated_at. */
export function getBalanceFreshness(
    pools: MilesPool[],
    now: Date = new Date(),
): BalanceFreshness | null {
    let oldestMs: number | null = null;
    let oldestIso: string | null = null;
    for (const pool of pools) {
        const stamp = pool.updated_at ?? pool.created_at;
        if (!stamp) continue;
        const ms = Date.parse(stamp);
        if (Number.isNaN(ms)) continue;
        if (oldestMs === null || ms < oldestMs) {
            oldestMs = ms;
            oldestIso = stamp;
        }
    }
    if (oldestMs === null || oldestIso === null) return null;
    const daysAgo = Math.max(0, Math.floor((now.getTime() - oldestMs) / MS_PER_DAY));
    return {
        oldestUpdatedAt: oldestIso,
        daysAgo,
        isStale: daysAgo >= STALE_BALANCE_DAYS,
    };
}
