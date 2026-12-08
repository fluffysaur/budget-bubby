import { describe, expect, it } from "vitest";
import type { PiggyBank, PiggyCoin } from "../../types/finance";
import {
    canManagePiggy,
    filterPiggiesForPerspective,
    findFullCrossingCoin,
    isPiggyVisibleForPerspective,
    pickHomePiggy,
    piggyProgress,
    piggyTotal,
} from "../piggyBank";

function makePiggy(overrides: Partial<PiggyBank> = {}): PiggyBank {
    return {
        id: "p1",
        household_id: "hh1",
        owner_id: null,
        name: "Ramen Jar",
        target_amount: 200,
        smashed_at: null,
        smashed_by: null,
        created_at: "2026-11-01T00:00:00.000Z",
        ...overrides,
    };
}

function makeCoin(overrides: Partial<PiggyCoin> = {}): PiggyCoin {
    return {
        id: "c1",
        household_id: "hh1",
        piggy_id: "p1",
        member_id: "m1",
        amount: 10,
        note: null,
        created_at: "2026-11-02T00:00:00.000Z",
        ...overrides,
    };
}

describe("piggyBank domain helpers", () => {
    it("sums coins per piggy with 2dp rounding", () => {
        const coins: PiggyCoin[] = [
            makeCoin({ id: "c1", piggy_id: "p1", amount: 0.1 }),
            makeCoin({ id: "c2", piggy_id: "p1", amount: 0.2 }),
            makeCoin({ id: "c3", piggy_id: "p2", amount: 50 }),
        ];
        expect(piggyTotal(coins, "p1")).toBe(0.3);
        expect(piggyTotal(coins, "p2")).toBe(50);
        expect(piggyTotal(coins, "missing")).toBe(0);
    });

    it("computes progress, full detection, and overflow above target", () => {
        expect(piggyProgress(120, 200)).toEqual({
            total: 120,
            target: 200,
            remaining: 80,
            overflow: 0,
            isFull: false,
            pct: 60,
        });

        expect(piggyProgress(200, 200)).toEqual({
            total: 200,
            target: 200,
            remaining: 0,
            overflow: 0,
            isFull: true,
            pct: 100,
        });

        expect(piggyProgress(230, 200)).toEqual({
            total: 230,
            target: 200,
            remaining: 0,
            overflow: 30,
            isFull: true,
            pct: 100,
        });
    });

    it("enforces personal vs shared piggy permissions", () => {
        const shared = makePiggy({ owner_id: null });
        const personal = makePiggy({ owner_id: "m1" });

        expect(canManagePiggy(shared, "m1")).toBe(true);
        expect(canManagePiggy(shared, "m2")).toBe(true);
        expect(canManagePiggy(personal, "m1")).toBe(true);
        expect(canManagePiggy(personal, "m2")).toBe(false);
        expect(canManagePiggy(personal, null)).toBe(false);
    });

    it("identifies the coin that pushed a piggy to its target", () => {
        const piggy = makePiggy({ id: "p1", target_amount: 50 });
        const under = [
            makeCoin({ id: "c1", amount: 20, created_at: "2026-11-01T01:00:00Z" }),
            makeCoin({ id: "c2", amount: 25, created_at: "2026-11-02T01:00:00Z" }),
        ];
        expect(findFullCrossingCoin(piggy, under)).toBeNull();

        const full = [
            ...under,
            makeCoin({
                id: "c3",
                member_id: "m2",
                amount: 10,
                created_at: "2026-11-03T01:00:00Z",
            }),
            makeCoin({
                id: "c4",
                member_id: "m1",
                amount: 5,
                created_at: "2026-11-04T01:00:00Z",
            }),
        ];
        expect(findFullCrossingCoin(piggy, full)?.id).toBe("c3");
    });

    it("picks pinned active piggy or falls back to manageable active piggy", () => {
        const smashed = makePiggy({
            id: "p-smashed",
            owner_id: "m1",
            smashed_at: "2026-11-10T00:00:00Z",
        });
        const partnerOnly = makePiggy({ id: "p-partner", owner_id: "m2" });
        const mine = makePiggy({ id: "p-mine", owner_id: "m1" });
        const shared = makePiggy({ id: "p-shared", owner_id: null });

        expect(
            pickHomePiggy([smashed, partnerOnly, mine, shared], "p-shared", "m1")
                ?.id,
        ).toBe("p-shared");

        // Ignores smashed pinned piggy and skips partner-only piggy
        expect(
            pickHomePiggy([smashed, partnerOnly, mine, shared], "p-smashed", "m1")
                ?.id,
        ).toBe("p-mine");

        // Falls back to partner-only if no manageable piggies exist
        expect(pickHomePiggy([smashed, partnerOnly], null, "m1")?.id).toBe(
            "p-partner",
        );

        expect(pickHomePiggy([smashed], null, "m1")).toBeNull();
    });
});

describe("isPiggyVisibleForPerspective / filterPiggiesForPerspective", () => {
    const shared = makePiggy({ id: "p-shared", owner_id: null });
    const mine = makePiggy({ id: "p-mine", owner_id: "m1" });
    const partner = makePiggy({ id: "p-partner", owner_id: "m2" });

    it("shows all piggies in household perspective", () => {
        expect(
            filterPiggiesForPerspective(
                [shared, mine, partner],
                "household",
                "m1",
            ).map((p) => p.id),
        ).toEqual(["p-shared", "p-mine", "p-partner"]);
    });

    it("shows mine + shared and excludes partner in single-member view", () => {
        expect(isPiggyVisibleForPerspective(shared, "personal", "m1")).toBe(
            true,
        );
        expect(isPiggyVisibleForPerspective(mine, "personal", "m1")).toBe(
            true,
        );
        expect(isPiggyVisibleForPerspective(partner, "personal", "m1")).toBe(
            false,
        );
        expect(
            filterPiggiesForPerspective(
                [shared, mine, partner],
                "personal",
                "m1",
            ).map((p) => p.id),
        ).toEqual(["p-shared", "p-mine"]);
    });

    it("returns empty when activeMember is unresolved in single-member view", () => {
        expect(
            filterPiggiesForPerspective(
                [shared, mine, partner],
                "personal",
                null,
            ),
        ).toEqual([]);
    });

    it("falls back in pickHomePiggy when the pinned piggy is filtered out", () => {
        const visible = filterPiggiesForPerspective(
            [shared, mine, partner],
            "personal",
            "m2",
        );
        expect(pickHomePiggy(visible, "p-mine", "m2")?.id).toBe("p-shared");

        const noVisible = filterPiggiesForPerspective(
            [mine],
            "personal",
            "m2",
        );
        expect(pickHomePiggy(noVisible, "p-mine", "m2")).toBeNull();
    });
});
