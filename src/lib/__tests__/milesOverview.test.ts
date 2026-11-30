import { describe, expect, it } from "vitest";
import {
    buildAirlineOverview,
    calculateMilesGoalProgress,
    getBalanceFreshness,
    getPoolPrimaryConversion,
    getSoonestExpiry,
} from "../milesMath";
import type { MilesConversionRule, MilesPool } from "../../types/finance";

const KF_RULE: MilesConversionRule = {
    airline_code: "KF",
    points_per_mile: 1,
    min_block_points: 1000,
    step_points: 1000,
    fee_sgd: 25,
};
const AM_RULE: MilesConversionRule = { ...KF_RULE, airline_code: "AM" };

function pool(overrides: Partial<MilesPool>): MilesPool {
    return {
        id: "p",
        household_id: "hh-1",
        owner_id: "mem-1",
        name: "Pool",
        kind: "bank_points",
        unit_label: "pts",
        balance: 0,
        conversion_rules: [],
        never_expires: false,
        ...overrides,
    };
}

describe("buildAirlineOverview", () => {
    const pools = [
        pool({ id: "kf-a", kind: "airline", airline_code: "KF", balance: 40000 }),
        pool({
            id: "kf-b",
            owner_id: "mem-2",
            kind: "airline",
            airline_code: "KF",
            balance: 10000,
        }),
        pool({ id: "bank-a", balance: 5500, conversion_rules: [KF_RULE, AM_RULE] }),
    ];

    it("lists only reachable airlines sorted by combined miles", () => {
        const rows = buildAirlineOverview(pools, ["AVIOS", "AM", "KF"]);
        expect(rows.map((r) => r.airlineCode)).toEqual(["KF", "AM"]);
        expect(rows[0].totalMiles).toBe(55000);
        expect(rows[0].directMiles).toBe(50000);
        expect(rows[0].bankConvertibleMiles).toBe(5000);
        expect(rows[0].orphanPoints).toBe(500);
    });

    it("splits miles per owner without pooling across members", () => {
        const [kf] = buildAirlineOverview(pools, ["KF"]);
        expect(kf.byOwner).toEqual([
            { ownerId: "mem-1", miles: 45000 },
            { ownerId: "mem-2", miles: 10000 },
        ]);
    });

    it("keeps a reachable airline with zero convertible miles", () => {
        const rows = buildAirlineOverview(
            [pool({ id: "small", balance: 400, conversion_rules: [KF_RULE] })],
            ["KF"],
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].totalMiles).toBe(0);
        expect(rows[0].byOwner).toEqual([]);
    });
});

describe("getPoolPrimaryConversion", () => {
    it("picks the best-yielding rule and reports block progress", () => {
        const better: MilesConversionRule = {
            ...AM_RULE,
            points_per_mile: 0.5,
        };
        const primary = getPoolPrimaryConversion(
            pool({ balance: 2500, conversion_rules: [KF_RULE, better] }),
        );
        expect(primary?.airlineCode).toBe("AM");
        expect(primary?.result.convertibleMiles).toBe(4000);
        expect(primary?.blockProgress).toBeCloseTo(0.5);
    });

    it("measures progress toward the minimum block when below it", () => {
        const primary = getPoolPrimaryConversion(
            pool({ balance: 250, conversion_rules: [KF_RULE] }),
        );
        expect(primary?.airlineCode).toBe("KF");
        expect(primary?.blockProgress).toBeCloseTo(0.25);
    });

    it("returns null for a pool with no usable rules", () => {
        expect(getPoolPrimaryConversion(pool({ balance: 1000 }))).toBeNull();
    });
});

describe("getSoonestExpiry", () => {
    it("returns the nearest expiring pool with a balance", () => {
        const result = getSoonestExpiry(
            [
                pool({ id: "far", balance: 10, next_expiry_date: "2027-02-01" }),
                pool({ id: "near", balance: 10, next_expiry_date: "2026-12-10" }),
                pool({ id: "empty", balance: 0, next_expiry_date: "2026-12-01" }),
                pool({ id: "never", balance: 10, never_expires: true }),
            ],
            "2026-11-30",
        );
        expect(result?.pool.id).toBe("near");
        expect(result?.daysUntilExpiry).toBe(10);
        expect(result?.status).toBe("expiring_soon");
    });

    it("returns null when nothing is within the warning window", () => {
        expect(
            getSoonestExpiry(
                [pool({ balance: 10, next_expiry_date: "2027-06-01" })],
                "2026-11-30",
            ),
        ).toBeNull();
    });
});

describe("getBalanceFreshness", () => {
    const now = new Date("2026-11-30T12:00:00Z");

    it("uses the stalest pool and flags 30+ days as stale", () => {
        const result = getBalanceFreshness(
            [
                pool({ updated_at: "2026-11-29T12:00:00Z" }),
                pool({ updated_at: "2026-10-20T12:00:00Z" }),
            ],
            now,
        );
        expect(result?.daysAgo).toBe(41);
        expect(result?.isStale).toBe(true);
    });

    it("is fresh under 30 days and null without timestamps", () => {
        expect(
            getBalanceFreshness([pool({ updated_at: "2026-11-20T12:00:00Z" })], now)
                ?.isStale,
        ).toBe(false);
        expect(getBalanceFreshness([pool({})], now)).toBeNull();
    });
});

describe("calculateMilesGoalProgress split", () => {
    it("separates direct and bank-convertible miles", () => {
        const progress = calculateMilesGoalProgress(
            { owner_id: null, target_airline: "KF", target_miles: 60000 },
            [
                pool({ id: "kf", kind: "airline", airline_code: "KF", balance: 30000 }),
                pool({ id: "bank", balance: 12000, conversion_rules: [KF_RULE] }),
            ],
        );
        expect(progress.directMiles).toBe(30000);
        expect(progress.bankConvertibleMiles).toBe(12000);
        expect(progress.remainingMiles).toBe(18000);
    });
});
