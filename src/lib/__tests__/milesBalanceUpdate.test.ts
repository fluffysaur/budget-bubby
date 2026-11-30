import { describe, expect, it } from "vitest";
import {
    buildBalanceUpdates,
    createBalanceDraft,
    getBalanceChange,
    getBestAirlineDelta,
    groupPoolsForUpdate,
    parseBalanceInput,
} from "../milesBalanceUpdate";
import type { MilesPool } from "../../types/finance";

function pool(overrides: Partial<MilesPool>): MilesPool {
    return {
        id: "p",
        household_id: "hh-1",
        owner_id: "me",
        name: "Pool",
        kind: "airline",
        airline_code: "KF",
        unit_label: "miles",
        balance: 1000,
        conversion_rules: [],
        never_expires: false,
        ...overrides,
    };
}

const mineOld = pool({ id: "a", updated_at: "2026-10-01T00:00:00Z" });
const mineNew = pool({ id: "b", updated_at: "2026-11-20T00:00:00Z" });
const mineNever = pool({ id: "c" });
const partner = pool({ id: "d", owner_id: "partner", name: "Partner KF" });

describe("groupPoolsForUpdate", () => {
    it("puts my pools first, stalest first, partner pools separately", () => {
        const groups = groupPoolsForUpdate(
            [mineNew, partner, mineOld, mineNever],
            "me",
        );
        expect(groups.mine.map((p) => p.id)).toEqual(["c", "a", "b"]);
        expect(groups.others.map((p) => p.id)).toEqual(["d"]);
    });

    it("treats everything as mine without an active member", () => {
        expect(groupPoolsForUpdate([partner], undefined).others).toEqual([]);
    });
});

describe("parseBalanceInput", () => {
    it("accepts commas and rejects blanks or negatives", () => {
        expect(parseBalanceInput("12,500")).toBe(12500);
        expect(parseBalanceInput(" ")).toBeNull();
        expect(parseBalanceInput("-1")).toBeNull();
        expect(parseBalanceInput("abc")).toBeNull();
    });
});

describe("buildBalanceUpdates", () => {
    const groups = groupPoolsForUpdate([mineOld, partner], "me");
    const drafts = {
        a: createBalanceDraft(mineOld),
        d: createBalanceDraft(partner),
    };

    it("stamps all my pools but skips untouched collapsed partner pools", () => {
        const result = buildBalanceUpdates(groups, drafts, {
            othersExpanded: false,
            touchedIds: new Set(),
        });
        expect(result.ok && result.updates.map((u) => u.id)).toEqual(["a"]);
    });

    it("includes partner pools once expanded or edited", () => {
        const expanded = buildBalanceUpdates(groups, drafts, {
            othersExpanded: true,
            touchedIds: new Set(),
        });
        const touched = buildBalanceUpdates(groups, drafts, {
            othersExpanded: false,
            touchedIds: new Set(["d"]),
        });
        expect(expanded.ok && expanded.updates).toHaveLength(2);
        expect(touched.ok && touched.updates).toHaveLength(2);
    });

    it("clears expiry for never-expiring pools and validates input", () => {
        const never = pool({ id: "n", never_expires: true });
        const ok = buildBalanceUpdates(
            { mine: [never], others: [] },
            {
                n: {
                    balance: "5,000",
                    nextExpiryDate: "2027-01-01",
                    expiringPoints: "9",
                },
            },
            { othersExpanded: false, touchedIds: new Set() },
        );
        expect(ok).toEqual({
            ok: true,
            updates: [
                {
                    id: "n",
                    balance: 5000,
                    next_expiry_date: null,
                    expiring_points: null,
                },
            ],
        });
        const bad = buildBalanceUpdates(
            { mine: [mineOld], others: [] },
            { a: { balance: "", nextExpiryDate: "", expiringPoints: "" } },
            { othersExpanded: false, touchedIds: new Set() },
        );
        expect(bad.ok).toBe(false);
    });
});

describe("change helpers", () => {
    it("reports typed change against the saved balance", () => {
        expect(getBalanceChange(mineOld, "3,400")).toBe(2400);
        expect(getBalanceChange(mineOld, "x")).toBeNull();
    });

    it("returns the best airline delta only when the airline is unchanged", () => {
        const before = [pool({ id: "kf", balance: 10000 })];
        const after = [pool({ id: "kf", balance: 13200 })];
        expect(getBestAirlineDelta(before, after, ["KF"])).toEqual({
            airlineCode: "KF",
            delta: 3200,
        });
        const switched = [
            pool({ id: "kf", balance: 10000 }),
            pool({ id: "am", airline_code: "AM", balance: 20000 }),
        ];
        expect(getBestAirlineDelta(before, switched, ["KF", "AM"])).toBeNull();
        expect(getBestAirlineDelta(before, before, ["KF"])).toBeNull();
    });
});
