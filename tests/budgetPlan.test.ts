import { describe, it, expect } from "vitest";
import {
    buildPlanAllocations,
    changeAllocation,
    changeShare,
    getAllocationPlan,
    getPlanPool,
} from "../src/lib/budgetPlan";
import type {
    BaseProfileAllocation,
    Category,
    RecurringItem,
} from "../src/types/finance";

const cat = (id: string, name: string): Category => ({
    id,
    household_id: "hh-1",
    name,
    color: "#10B981",
    icon: "tag",
    is_system: false,
    group: name === "Savings" ? "allocation" : "spendable",
});
const CATEGORIES = [
    cat("food", "Food"),
    cat("save", "Savings"),
    cat("buf", "Buffer"),
];
const alloc = (id: string, pct: number): BaseProfileAllocation => ({
    id: `a-${id}`,
    profile_id: "p1",
    category_id: id,
    target_percentage: pct,
});
const plan = (pool = 4000) =>
    getAllocationPlan(pool, CATEGORIES, [
        alloc("food", 0.2),
        alloc("save", 0.7),
        alloc("buf", 0.1),
    ]);
const total = (f: Record<string, number>) =>
    Object.values(f).reduce((a, b) => a + b, 0);

describe("changeAllocation", () => {
    it("takes an increase from Buffer and leaves the rest alone", () => {
        const next = changeAllocation(plan(), "food", 900);
        expect(next.buffer).toBe(300);
        expect(next.fractions.save).toBe(0.7);
        expect(total(next.fractions)).toBeCloseTo(1, 8);
        expect(next).toMatchObject({ max: 1200, exceeds: false });
    });

    it("gives a decrease back to Buffer", () => {
        expect(changeAllocation(plan(), "food", 0).buffer).toBe(1200);
    });

    it("works for a set-aside category too", () => {
        expect(changeAllocation(plan(), "save", 2900).buffer).toBe(300);
    });

    it("allows exactly the amount that empties Buffer, and no more", () => {
        expect(changeAllocation(plan(), "food", 1200)).toMatchObject({
            buffer: 0,
            exceeds: false,
        });
        expect(changeAllocation(plan(), "food", 1200.01)).toMatchObject({
            buffer: 0,
            exceeds: true,
        });
    });

    it.each([4308.33, 3777.77, 7123.45, 19999.99])(
        "stores any amount to the cent on a pool of %s",
        (pool) => {
            for (const amount of [0.01, 33.33, 430, 431.27]) {
                const { fractions } = changeAllocation(
                    plan(pool),
                    "food",
                    amount,
                );
                // Same rounding as the service when it writes the month
                expect(Math.round(pool * fractions.food * 100) / 100).toBe(
                    amount,
                );
                // Still exact once stored as numeric(9, 8)
                expect(Number(fractions.food.toFixed(8))).toBe(fractions.food);
                expect(total(fractions)).toBeCloseTo(1, 8);
            }
        },
    );

    it("has no room when the other categories already use everything", () => {
        const over = getAllocationPlan(4000, CATEGORIES, [
            alloc("food", 0.3),
            alloc("save", 1.1),
        ]);
        expect(changeAllocation(over, "food", 10)).toMatchObject({
            max: 0,
            buffer: 0,
            exceeds: true,
        });
    });

    it("copes with no income", () => {
        const next = changeAllocation(plan(0), "food", 10);
        expect(next).toMatchObject({ max: 0, exceeds: true });
        expect(next.fractions.food).toBe(0);
    });
});

describe("getAllocationPlan", () => {
    it("reports no Buffer and fills unset categories with 0", () => {
        const p = getAllocationPlan(4000, CATEGORIES.slice(0, 2), [
            alloc("food", 0.2),
        ]);
        expect(p.bufferId).toBeNull();
        expect(p.fractions).toEqual({ food: 0.2, save: 0 });
    });
});

describe("changeShare", () => {
    it("keeps the share exact and gives Buffer the rest", () => {
        const next = changeShare(plan(4308.33), "food", 15);
        expect(next.fractions).toMatchObject({ food: 0.15, save: 0.7 });
        expect(next.bufferFraction).toBe(0.15);
        expect(next.amount).toBe(646.25);
        expect(total(next.fractions)).toBeCloseTo(1, 8);
    });

    it("can use all of Buffer but no more", () => {
        expect(changeShare(plan(), "food", 30)).toMatchObject({
            buffer: 0,
            maxFraction: 0.3,
            exceeds: false,
        });
        expect(changeShare(plan(), "food", 35).exceeds).toBe(true);
    });
});

describe("getPlanPool", () => {
    it("takes off CPF and the member's recurring tax and insurance", () => {
        const profile = {
            id: "p1",
            household_id: "hh-1",
            owner_id: "m1",
            gross_salary: 5000,
            cpf_employee_rate: 0.2,
            tithing_enabled: true,
            updated_at: "",
        };
        expect(getPlanPool(profile, [], "2026-12")).toEqual({
            pool: 4000,
            taxes: 0,
            insurance: 0,
        });
        const tax = {
            id: "r1",
            household_id: "hh-1",
            owner_id: "m1",
            name: "Tax",
            type: "tax",
            amount: 100,
            frequency: "monthly",
            is_active: true,
        } as unknown as RecurringItem;
        expect(getPlanPool(profile, [tax], "2026-12").pool).toBe(3900);
    });
});

describe("buildPlanAllocations", () => {
    it("keeps stored ids and writes every category", () => {
        const id = "11111111-1111-4111-8111-111111111111";
        const rows = buildPlanAllocations(
            "p1",
            CATEGORIES,
            [{ ...alloc("food", 0.2), id }],
            (c) => (c === "food" ? 0.25 : 0),
        );
        expect(rows).toHaveLength(3);
        expect(rows[0]).toEqual({
            id,
            profile_id: "p1",
            category_id: "food",
            target_percentage: 0.25,
        });
        expect(rows[1].id).toBeTruthy();
    });
});
