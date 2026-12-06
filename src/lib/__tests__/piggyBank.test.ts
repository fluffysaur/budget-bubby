import { describe, expect, it } from "vitest";
import type { PiggyBank, PiggyCoin } from "../../types/finance";
import {
    canManagePiggy,
    findFullCrossingCoin,
    pickHomePiggy,
    piggyProgress,
    piggySavedTotal,
    piggyTotal,
} from "../piggyBank";
import { buildExpenseInputFromDraft } from "../expenseFormDraft";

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

    it("tracks current balance vs total saved across withdrawals", () => {
        const coins: PiggyCoin[] = [
            makeCoin({ id: "c1", piggy_id: "p1", amount: 50 }),
            makeCoin({ id: "c2", piggy_id: "p1", amount: 30 }),
            makeCoin({ id: "c3", piggy_id: "p1", amount: -25 }),
        ];
        expect(piggyTotal(coins, "p1")).toBe(55);
        expect(piggySavedTotal(coins, "p1")).toBe(80);

        const overdrawn = [
            ...coins,
            makeCoin({ id: "c4", piggy_id: "p1", amount: -60 }),
        ];
        expect(piggyTotal(overdrawn, "p1")).toBe(0);
        expect(piggySavedTotal(overdrawn, "p1")).toBe(80);
    });

    it("builds piggy-funded expense input without category or goal", () => {
        const input = buildExpenseInputFromDraft({
            amount: 24.5,
            currencyCode: "SGD",
            item: "Matcha",
            categoryId: "cat-food",
            categoryManuallySelected: false,
            isGoalSpend: false,
            selectedGoalId: "",
            isPiggySpend: true,
            selectedPiggyId: "p1",
            payerId: "m1",
            isShared: false,
            splitRatio: 0.5,
            date: "2026-12-07",
            time: "10:00",
            remarks: "",
            tags: [],
        });

        expect(input.piggy_id).toBe("p1");
        expect(input.goal_id).toBeNull();
        expect(input.category_id).toBeNull();
        expect(input.partner_category_id).toBeNull();
        expect(input.amount).toBe(24.5);
    });
});
