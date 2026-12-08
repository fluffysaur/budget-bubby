import { describe, expect, it } from "vitest";
import {
    calculateAirlineSummary,
    calculateMilesFromPoints,
    calculateMilesGoalProgress,
    calculatePoolConversion,
    filterMilesGoalsForPerspective,
    filterPoolsForPerspective,
    getExpiryStatus,
    getValidTransferOptions,
    isValidTransferBlock,
} from "../milesMath";
import { BANK_MILES_PRESETS, getPresetByKey } from "../milesPresets";
import type { MilesGoal, MilesPool } from "../../types/finance";

function makeBankPool(
    presetKey: string,
    balance: number,
    ownerId = "mem-1",
    overrides: Partial<MilesPool> = {},
): MilesPool {
    const preset = getPresetByKey(presetKey);
    if (!preset) {
        throw new Error(`Unknown preset ${presetKey}`);
    }
    return {
        id: `pool-${presetKey}-${ownerId}`,
        household_id: "hh-1",
        owner_id: ownerId,
        name: preset.name,
        kind: "bank_points",
        preset_key: preset.key,
        airline_code: null,
        unit_label: preset.unitLabel,
        balance,
        conversion_rules: preset.conversionRules,
        never_expires: preset.neverExpires,
        next_expiry_date: null,
        expiring_points: null,
        ...overrides,
    };
}

function makeAirlinePool(
    airlineCode: string,
    balance: number,
    ownerId = "mem-1",
): MilesPool {
    return {
        id: `pool-${airlineCode}-${ownerId}`,
        household_id: "hh-1",
        owner_id: ownerId,
        name: airlineCode,
        kind: "airline",
        preset_key: `airline_${airlineCode.toLowerCase()}`,
        airline_code: airlineCode,
        unit_label: "miles",
        balance,
        conversion_rules: [],
        never_expires: false,
    };
}

describe("milesMath", () => {
    describe("SG presets block & remainder math", () => {
        it("covers all 9 required SG bank/aggregator presets", () => {
            const keys = BANK_MILES_PRESETS.map((p) => p.key);
            expect(keys).toEqual(
                expect.arrayContaining([
                    "ocbc_90n",
                    "ocbc_dollars",
                    "citi_miles",
                    "citi_typ",
                    "hsbc_rewards",
                    "sc_360_t1",
                    "sc_360_t2",
                    "uob_uni",
                    "heymax",
                ]),
            );
        });

        it("computes OCBC 90°N 1:1 with 1,000 min/step", () => {
            const pool = makeBankPool("ocbc_90n", 15500);
            const res = calculatePoolConversion(pool, "KF");
            expect(res.canTransfer).toBe(true);
            expect(res.convertiblePoints).toBe(15000);
            expect(res.convertibleMiles).toBe(15000);
            expect(res.orphanPoints).toBe(500);
            expect(res.pointsToNextBlock).toBe(500);
            expect(res.feeSgd).toBe(25);
        });

        it("computes OCBC$ 2.5:1 with 25,000 min/step", () => {
            const pool = makeBankPool("ocbc_dollars", 52000);
            const res = calculatePoolConversion(pool, "KF");
            expect(res.canTransfer).toBe(true);
            expect(res.convertiblePoints).toBe(50000);
            expect(res.convertibleMiles).toBe(20000);
            expect(res.orphanPoints).toBe(2000);
            expect(res.pointsToNextBlock).toBe(23000);
            expect(res.feeSgd).toBe(25);
        });

        it("computes Citi Miles 1:1 with 10,000 min/step and exact block zero orphan", () => {
            const pool = makeBankPool("citi_miles", 20000);
            const res = calculatePoolConversion(pool, "KF");
            expect(res.convertiblePoints).toBe(20000);
            expect(res.convertibleMiles).toBe(20000);
            expect(res.orphanPoints).toBe(0);
            expect(res.pointsToNextBlock).toBe(10000);
            expect(res.feeSgd).toBe(27.25);
        });

        it("computes Citi ThankYou Points 2.5:1 with 25,000 min/step", () => {
            const pool = makeBankPool("citi_typ", 30000);
            const res = calculatePoolConversion(pool, "AM");
            expect(res.convertiblePoints).toBe(25000);
            expect(res.convertibleMiles).toBe(10000);
            expect(res.orphanPoints).toBe(5000);
            expect(res.pointsToNextBlock).toBe(20000);
        });

        it("computes HSBC Rewards differing ratios for KrisFlyer (3:1, 30k min, 6k step) vs Asia Miles (2.5:1, 25k min, 5k step)", () => {
            const pool = makeBankPool("hsbc_rewards", 36000);
            const kf = calculatePoolConversion(pool, "KF");
            expect(kf.convertiblePoints).toBe(36000);
            expect(kf.convertibleMiles).toBe(12000);
            expect(kf.orphanPoints).toBe(0);
            expect(kf.feeSgd).toBe(0);

            const am = calculatePoolConversion(pool, "AM");
            expect(am.convertiblePoints).toBe(35000);
            expect(am.convertibleMiles).toBe(14000);
            expect(am.orphanPoints).toBe(1000);
            expect(am.pointsToNextBlock).toBe(4000);
            expect(am.feeSgd).toBe(0);
        });

        it("computes Standard Chartered 360° Tier 1 (2.5:1) and Tier 2 (3.5:1)", () => {
            const t1 = makeBankPool("sc_360_t1", 55000);
            const t1Res = calculatePoolConversion(t1, "KF");
            expect(t1Res.convertiblePoints).toBe(50000);
            expect(t1Res.convertibleMiles).toBe(20000);
            expect(t1Res.orphanPoints).toBe(5000);

            const t2 = makeBankPool("sc_360_t2", 72000);
            const t2Res = calculatePoolConversion(t2, "KF");
            expect(t2Res.convertiblePoints).toBe(70000);
            expect(t2Res.convertibleMiles).toBe(20000);
            expect(t2Res.orphanPoints).toBe(2000);
            expect(t2Res.pointsToNextBlock).toBe(33000);
        });

        it("computes UOB UNI$ 0.5:1 (5,000 UNI$ = 10,000 miles)", () => {
            const pool = makeBankPool("uob_uni", 7500);
            const res = calculatePoolConversion(pool, "KF");
            expect(res.canTransfer).toBe(true);
            expect(res.convertiblePoints).toBe(5000);
            expect(res.convertibleMiles).toBe(10000);
            expect(res.orphanPoints).toBe(2500);
            expect(res.pointsToNextBlock).toBe(2500);
            expect(res.feeSgd).toBe(25);
        });

        it("flags HeyMax Max Miles as ineligible for KrisFlyer and eligible 1:1 for Asia Miles", () => {
            const pool = makeBankPool("heymax", 12500);
            const kf = calculatePoolConversion(pool, "KF");
            expect(kf.canTransfer).toBe(false);
            expect(kf.convertibleMiles).toBe(0);

            const am = calculatePoolConversion(pool, "AM");
            expect(am.canTransfer).toBe(true);
            expect(am.convertiblePoints).toBe(12000);
            expect(am.convertibleMiles).toBe(12000);
            expect(am.orphanPoints).toBe(500);
            expect(am.feeSgd).toBe(0);
        });

        it("handles below-minimum-block balances without fees", () => {
            const pool = makeBankPool("citi_miles", 8200);
            const res = calculatePoolConversion(pool, "KF");
            expect(res.canTransfer).toBe(true);
            expect(res.convertiblePoints).toBe(0);
            expect(res.convertibleMiles).toBe(0);
            expect(res.orphanPoints).toBe(8200);
            expect(res.pointsToNextBlock).toBe(1800);
            expect(res.feeSgd).toBe(0);
        });
    });

    describe("household non-pooling rules", () => {
        it("does not merge below-block balances across partners or banks", () => {
            const partner1Citi = makeBankPool("citi_miles", 6000, "mem-1");
            const partner2Citi = makeBankPool("citi_miles", 6000, "mem-2");
            const partner1Kf = makeAirlinePool("KF", 15000, "mem-1");
            const partner2He = makeBankPool("heymax", 10000, "mem-2");

            const summary = calculateAirlineSummary(
                [partner1Citi, partner2Citi, partner1Kf, partner2He],
                "KF",
            );

            // 6k + 6k Citi is NOT pooled into 12k; both are < 10k min block -> 0 bank miles
            expect(summary.bankConvertibleMiles).toBe(0);
            expect(summary.directAirlineMiles).toBe(15000);
            expect(summary.convertibleMiles).toBe(15000);
            expect(summary.orphanPoints).toBe(12000);
            expect(summary.totalFeeSgd).toBe(0);
            expect(summary.ineligiblePoolCount).toBe(1);
        });
    });

    describe("transfer validation & helpers", () => {
        it("enumerates valid block values and validates block increments", () => {
            const pool = makeBankPool("hsbc_rewards", 45000);
            const opts = getValidTransferOptions(pool, "KF");
            expect(opts?.validPointValues).toEqual([30000, 36000, 42000]);
            expect(calculateMilesFromPoints(36000, 3)).toBe(12000);

            const rule = pool.conversion_rules[0];
            expect(isValidTransferBlock(36000, rule, 45000)).toBe(true);
            expect(isValidTransferBlock(31000, rule, 45000)).toBe(false);
            expect(isValidTransferBlock(24000, rule, 45000)).toBe(false);
            expect(isValidTransferBlock(48000, rule, 45000)).toBe(false);
        });
    });

    describe("expiry status", () => {
        it("identifies never expires, 90-day warning window, ok, and expired", () => {
            expect(
                getExpiryStatus(
                    { never_expires: true, next_expiry_date: "2026-12-01" },
                    "2026-11-30",
                ).status,
            ).toBe("never");

            expect(
                getExpiryStatus(
                    { never_expires: false, next_expiry_date: "2027-02-28" },
                    "2026-11-30",
                ),
            ).toEqual({ status: "expiring_soon", daysUntilExpiry: 90 });

            expect(
                getExpiryStatus(
                    { never_expires: false, next_expiry_date: "2027-03-01" },
                    "2026-11-30",
                ),
            ).toEqual({ status: "ok", daysUntilExpiry: 91 });

            expect(
                getExpiryStatus(
                    { never_expires: false, next_expiry_date: "2026-11-29" },
                    "2026-11-30",
                ),
            ).toEqual({ status: "expired", daysUntilExpiry: -1 });
        });
    });

    describe("miles goals progress & perspective filtering", () => {
        const pools: MilesPool[] = [
            makeAirlinePool("KF", 40000, "mem-1"),
            makeBankPool("citi_miles", 25000, "mem-1"), // 20k KF
            makeAirlinePool("KF", 15000, "mem-2"),
            makeBankPool("ocbc_90n", 10500, "mem-2"), // 10k KF
        ];

        const householdGoal: MilesGoal = {
            id: "goal-hh",
            household_id: "hh-1",
            owner_id: null,
            name: "Tokyo Business for 2",
            target_airline: "KF",
            target_miles: 208000,
        };

        const mem1Goal: MilesGoal = {
            id: "goal-m1",
            household_id: "hh-1",
            owner_id: "mem-1",
            name: "Bali Solo",
            target_airline: "KF",
            target_miles: 30000,
        };

        const mem2Goal: MilesGoal = {
            id: "goal-m2",
            household_id: "hh-1",
            owner_id: "mem-2",
            name: "Bangkok",
            target_airline: "KF",
            target_miles: 27000,
        };

        it("computes household goal progress against combined non-pooled convertible miles", () => {
            const progress = calculateMilesGoalProgress(householdGoal, pools);
            // mem-1: 40k + 20k = 60k; mem-2: 15k + 10k = 25k; total = 85k
            expect(progress.currentMiles).toBe(85000);
            expect(progress.remainingMiles).toBe(123000);
            expect(progress.percentage).toBe(41);
            expect(progress.isAchieved).toBe(false);
        });

        it("computes partner goal progress against only that partner's pools", () => {
            const progress = calculateMilesGoalProgress(mem1Goal, pools);
            expect(progress.currentMiles).toBe(60000);
            expect(progress.remainingMiles).toBe(0);
            expect(progress.percentage).toBe(100);
            expect(progress.isAchieved).toBe(true);
        });

        it("filters pools and goals per perspective", () => {
            expect(
                filterPoolsForPerspective(pools, "member", "mem-1"),
            ).toHaveLength(2);
            const visibleGoals = filterMilesGoalsForPerspective(
                [householdGoal, mem1Goal, mem2Goal],
                "member",
                "mem-1",
            );
            expect(visibleGoals.map((g) => g.id)).toEqual([
                "goal-hh",
                "goal-m1",
            ]);
        });

        it("returns empty pools and goals when member perspective has no resolved activeMemberId", () => {
            expect(filterPoolsForPerspective(pools, "member", undefined)).toEqual(
                [],
            );
            expect(
                filterMilesGoalsForPerspective(
                    [householdGoal, mem1Goal, mem2Goal],
                    "member",
                    undefined,
                ),
            ).toEqual([]);
        });
    });
});
