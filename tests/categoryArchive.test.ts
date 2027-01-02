/** Archiving a category in the mock service, seen from every screen (#513). */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockFinanceService as service } from "../src/services/mockFinanceService";
import { combineMonthlyBudgets } from "../src/lib/combineMonthlyBudgets";
import {
    calculateExpenseTrends,
    calculateSpendableMonth,
    calculateSpendablePacing,
    filterCategoriesForMember,
} from "../src/lib/financialFormulas";
import {
    getArchivedCategories,
    isCategoryArchived,
} from "../src/lib/categoryArchives";
import { planCategoryArchive } from "../src/lib/categoryArchivePlan";
import type {
    Category,
    Expense,
    Perspective,
    RecurringItem,
} from "../src/types/finance";

const HH = "hh-1";
const ME = "mem-1";
const PARTNER = "mem-2";
const NOW = "2026-11";
const NEXT = "2026-12";
const PAST = ["2026-08", "2026-09", "2026-10"];

const category = (
    id: string,
    name: string,
    extra: Partial<Category> = {},
): Category => ({
    id,
    household_id: HH,
    member_id: null,
    name,
    color: "#000000",
    icon: "tag",
    is_system: false,
    group: "spendable",
    ...extra,
});

let nextId = 0;
const spend = (date: string, extra: Partial<Expense> = {}): Expense => ({
    id: `e-${nextId++}`,
    household_id: HH,
    payer_id: ME,
    category_id: "fun",
    date,
    item: "Demo",
    amount: 100,
    is_shared: false,
    split_ratio: 0.5,
    settled: false,
    ...extra,
});

const recurring = (extra: Partial<RecurringItem> = {}): RecurringItem => ({
    id: "r-1",
    household_id: HH,
    owner_id: ME,
    name: "Demo Stream",
    type: "subscription",
    amount: 20,
    frequency: "monthly",
    monthly_amortized_amount: 20,
    start_date: "2026-01-05",
    due_day: 5,
    category_id: "fun",
    ...extra,
});

const PLAN = { food: 0.3, fun: 0.2, savings: 0.3, buffer: 0.2 };

function seed(
    options: {
        expenses?: Expense[];
        recurringItems?: RecurringItem[];
        categories?: Category[];
    } = {},
) {
    service.resetData();
    const profile = (owner_id: string) => ({
        id: `p-${owner_id}`,
        household_id: HH,
        owner_id,
        gross_salary: 5000,
        cpf_employee_rate: 0.2,
        tithing_enabled: false,
    });
    const categories = options.categories ?? [
        category("food", "Food"),
        category("fun", "Fun"),
        category("savings", "Savings", { group: "allocation" }),
        category("buffer", "Buffer"),
        category("pets", "Pets", { member_id: PARTNER }),
    ];
    const ids = new Set(categories.map((c) => c.id));
    Object.assign(service.state, {
        categories,
        baseProfiles: [profile(ME), profile(PARTNER)],
        baseAllocations: [ME, PARTNER].flatMap((owner) =>
            Object.entries(PLAN)
                .filter(([id]) => ids.has(id))
                .map(([category_id, target_percentage]) => ({
                    id: `a-${owner}-${category_id}`,
                    profile_id: `p-${owner}`,
                    category_id,
                    target_percentage,
                })),
        ),
        expenses: options.expenses ?? [],
        recurringItems: options.recurringItems ?? [],
        monthlyBudgets: [],
        monthlyBudgetCategories: [],
        bonusEvents: [],
    });
}

/** What Budget, Home, Trends and surplus each say a category and month cost. */
async function screens(month: string, perspective: Perspective, memberId = ME) {
    const [expenses, categories, recurringItems, history] = await Promise.all([
        service.getExpenses(),
        service.getCategories(),
        service.getRecurringItems(),
        service.getMonthlyBudgetHistory([month]),
    ]);
    const budget =
        perspective === "household"
            ? combineMonthlyBudgets(
                  await Promise.all([
                      service.getMonthlyBudget(month, ME),
                      service.getMonthlyBudget(month, PARTNER),
                  ]),
                  month,
              )!
            : await service.getMonthlyBudget(month, memberId);
    const trends = calculateExpenseTrends(
        expenses,
        categories,
        recurringItems,
        perspective,
        memberId,
        month,
        1,
        {
            budgetHistory: history,
            baseProfiles: await service.getBaseProfiles(),
            baseAllocations: await service.getBaseAllocations(),
        },
    );
    const surplus = calculateSpendableMonth(month, {
        history: await service.getMonthlyBudgetHistory([month]),
        expenses,
        categories,
        recurringItems,
        memberId,
        perspective,
    });
    const pacing = calculateSpendablePacing({
        month,
        todayDate: `${month}-15`,
        memberId,
        perspective,
        expenses,
        categories,
        recurringItems,
        monthlyBudget: budget,
    });
    return { budget, trends: trends.monthlySeries[0], surplus, pacing };
}

const rowsOf = (detail: {
    categories: {
        category_id: string;
        allocated_amount: number;
        actualSpent?: number;
        category?: Category;
    }[];
}) =>
    Object.fromEntries(
        detail.categories.map((c) => [
            c.category_id,
            [c.allocated_amount, c.actualSpent ?? 0],
        ]),
    );

/** Every screen for both people and Combined, for one month. */
async function everything(month: string) {
    const views: [Perspective, string][] = [
        ["personal", ME],
        ["personal", PARTNER],
        ["household", ME],
    ];
    const all = [];
    for (const [perspective, memberId] of views) {
        const s = await screens(month, perspective, memberId);
        all.push({
            rows: Object.entries(rowsOf(s.budget)).sort(),
            names: s.budget.categories.map((c) => c.category?.name).sort(),
            totalSpent: s.budget.totalSpent,
            remaining: s.budget.totalRemaining,
            trends: s.trends,
            surplus: s.surplus,
            pacing: s.pacing,
        });
    }
    return all;
}

/** Opens each month once, as browsing the app does, which saves its budget. */
async function openMonths(months: string[]) {
    for (const month of months) {
        await service.getMonthlyBudget(month, ME);
        await service.getMonthlyBudget(month, PARTNER);
    }
}

const archive = (category_id = "fun", replacement_category_id?: string) =>
    service.archiveCategory({
        category_id,
        member_id: ME,
        replacement_category_id,
    });

const savePlan = async (shares: Record<string, number>, gross = 5000) => {
    const profile = (await service.getBaseProfiles()).find(
        (p) => p.owner_id === ME,
    )!;
    await service.updateBaseProfile(
        { ...profile, gross_salary: gross },
        Object.entries(shares).map(([category_id, target_percentage]) => ({
            id: `a-${ME}-${category_id}`,
            profile_id: profile.id,
            category_id,
            target_percentage,
        })),
    );
};

const planOf = async (memberId = ME) =>
    Object.fromEntries(
        (await service.getBaseAllocations(`p-${memberId}`)).map((a) => [
            a.category_id,
            a.target_percentage,
        ]),
    );

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-15T04:00:00Z"));
});
afterEach(() => {
    vi.useRealTimers();
    service.resetData();
});

describe("past months", () => {
    const history = () => [
        ...PAST.flatMap((m) => [
            spend(`${m}-03`),
            spend(`${m}-04`, { is_shared: true, amount: 60 }),
            spend(`${m}-05`, {
                is_shared: true,
                payer_id: PARTNER,
                amount: 80,
            }),
            spend(`${m}-06`, { payer_id: PARTNER, category_id: "food" }),
        ]),
    ];

    it.each([
        ["this month", []],
        ["next month", [spend(`${NOW}-02`)]],
    ])(
        "stay the same for both people when it starts %s",
        async (_label, thisMonth) => {
            seed({
                expenses: [...history(), ...thisMonth],
                recurringItems: [
                    recurring(),
                    recurring({ id: "r-2", owner_id: undefined, amount: 50 }),
                ],
            });
            await openMonths([...PAST, NOW, NEXT]);
            const before = [];
            for (const m of PAST) before.push(await everything(m));

            await archive("fun", "food");
            // And again after both save their plan
            await savePlan({ food: 0.5, savings: 0.3, buffer: 0.2 }, 6000);

            const after = [];
            for (const m of PAST) after.push(await everything(m));
            expect(after).toEqual(before);
        },
    );

    it("keep the category when their budget is first opened afterwards", async () => {
        seed({ expenses: history() });
        await openMonths(["2026-09"]);
        const saved = rowsOf(await service.getMonthlyBudget("2026-09", ME));
        await archive();
        expect(rowsOf(await service.getMonthlyBudget("2026-10", ME))).toEqual(
            saved,
        );
    });
});

describe("when it starts", () => {
    it("leaves this month with nothing spent in it, and Buffer takes its share", async () => {
        seed();
        await openMonths([NOW, NEXT]);
        const result = await archive();
        expect(result).toMatchObject({ from_month: NOW, percentage: 0.2 });
        for (const month of [NOW, NEXT]) {
            expect(rowsOf(await service.getMonthlyBudget(month, ME))).toEqual({
                food: [1200, 0],
                savings: [1200, 0],
                buffer: [1600, 0],
            });
        }
        expect(await planOf()).toEqual({
            food: 0.3,
            savings: 0.3,
            buffer: 0.4,
        });
    });

    it("leaves next month when used this month", async () => {
        seed({ expenses: [spend(`${NOW}-02`)] });
        await openMonths([NOW, NEXT]);
        expect((await archive()).from_month).toBe(NEXT);
        expect(rowsOf(await service.getMonthlyBudget(NOW, ME))).toEqual({
            food: [1200, 0],
            fun: [800, 100],
            savings: [1200, 0],
            buffer: [800, 0],
        });
        expect(rowsOf(await service.getMonthlyBudget(NEXT, ME))).toEqual({
            food: [1200, 0],
            savings: [1200, 0],
            buffer: [1600, 0],
        });
    });

    it("counts a partner's shared spend as used, unless filed elsewhere for the member", async () => {
        const shared = { payer_id: PARTNER, is_shared: true };
        seed({ expenses: [spend(`${NOW}-02`, shared)] });
        expect((await archive()).from_month).toBe(NEXT);

        seed({
            expenses: [
                spend(`${NOW}-02`, { ...shared, partner_category_id: "food" }),
            ],
        });
        expect((await archive()).from_month).toBe(NOW);

        seed({ expenses: [spend(`${NOW}-02`, { payer_id: PARTNER })] });
        expect((await archive()).from_month).toBe(NOW);
    });

    it("waits for next month when this one is locked", async () => {
        seed();
        await openMonths([NOW]);
        for (const b of service.state.monthlyBudgets) b.is_locked = true;
        const before = rowsOf(await service.getMonthlyBudget(NOW, ME));
        expect((await archive()).from_month).toBe(NEXT);
        expect(rowsOf(await service.getMonthlyBudget(NOW, ME))).toEqual(before);
    });

    it("keeps this month's row when the plan is saved later in the month", async () => {
        seed({ expenses: [spend(`${NOW}-02`)] });
        await openMonths([NOW, NEXT]);
        await archive();
        await savePlan({ food: 0.4, savings: 0.3, buffer: 0.3 });
        await savePlan({ food: 0.35, savings: 0.3, buffer: 0.35 });
        expect(rowsOf(await service.getMonthlyBudget(NOW, ME))).toEqual({
            food: [1400, 0],
            fun: [800, 100],
            savings: [1200, 0],
            buffer: [600, 0],
        });
        expect(rowsOf(await service.getMonthlyBudget(NEXT, ME))).toEqual({
            food: [1400, 0],
            savings: [1200, 0],
            buffer: [1400, 0],
        });
    });

    it("never plans more than take-home in the month that keeps it", async () => {
        seed({ expenses: [spend(`${NOW}-02`)] });
        await openMonths([NOW]);
        await archive();
        await savePlan({ food: 0.65, savings: 0.3, buffer: 0.05 });
        const { budget, categories } = await service.getMonthlyBudget(NOW, ME);
        const planned = categories.reduce((s, c) => s + c.allocated_amount, 0);
        expect(categories.find((c) => c.category_id === "fun")).toMatchObject({
            allocated_amount: 800,
        });
        expect(planned).toBeLessThanOrEqual(budget.after_deductions + 0.02);
    });

    it("leaves a month created later without it", async () => {
        seed({ expenses: [spend(`${NOW}-02`)] });
        await archive();
        // First opened after archiving: this month still has it, next doesn't
        expect(rowsOf(await service.getMonthlyBudget(NOW, ME))).toMatchObject({
            fun: [800, 100],
            buffer: [800, 0],
        });
        vi.setSystemTime(new Date("2026-12-03T04:00:00Z"));
        expect(rowsOf(await service.getMonthlyBudget(NEXT, ME))).toEqual({
            food: [1200, 0],
            savings: [1200, 0],
            buffer: [1600, 0],
        });
    });

    it("gives an old copy of the plan's share to Buffer", async () => {
        seed();
        await archive();
        await savePlan(PLAN); // opened before archiving, so it still lists Fun
        expect(await planOf()).toEqual({
            food: 0.3,
            savings: 0.3,
            buffer: 0.4,
        });
    });
});

describe("only for the member doing it", () => {
    it("leaves the partner's plan, budget and pickers alone", async () => {
        seed();
        await openMonths([NOW, NEXT]);
        const before = [
            rowsOf(await service.getMonthlyBudget(NOW, PARTNER)),
            rowsOf(await service.getMonthlyBudget(NEXT, PARTNER)),
            await planOf(PARTNER),
        ];
        await archive();
        expect([
            rowsOf(await service.getMonthlyBudget(NOW, PARTNER)),
            rowsOf(await service.getMonthlyBudget(NEXT, PARTNER)),
            await planOf(PARTNER),
        ]).toEqual(before);

        const categories = await service.getCategories();
        const ids = (member: string) =>
            filterCategoriesForMember(categories, member).map((c) => c.id);
        expect(ids(ME)).not.toContain("fun");
        expect(ids(PARTNER)).toContain("fun");
        expect(getArchivedCategories(categories, ME)).toHaveLength(1);
        expect(getArchivedCategories(categories, PARTNER)).toHaveLength(0);
    });

    it("leaves the pickers at once, even if it starts next month", async () => {
        seed({ expenses: [spend(`${NOW}-02`)] });
        await archive();
        const categories = await service.getCategories();
        expect(
            filterCategoriesForMember(categories, ME).map((c) => c.id),
        ).not.toContain("fun");
        // Editing what uses it still lists it
        expect(
            filterCategoriesForMember(categories, ME, "fun").map((c) => c.id),
        ).toContain("fun");
    });

    it("stays in Combined while the other person uses it", async () => {
        seed();
        await archive();
        const combined = await screens(NOW, "household");
        expect(rowsOf(combined.budget)).toMatchObject({ fun: [800, 0] });
    });
});

describe("Buffer rule", () => {
    /** The four screens agree on what Buffer and the month cost. */
    async function agree(
        perspective: Perspective,
        memberId: string,
        expected: { buffer: number; total: number; month?: string },
    ) {
        const s = await screens(expected.month ?? NOW, perspective, memberId);
        const buffer = s.budget.categories.find(
            (c) => c.category_id === "buffer",
        );
        expect(buffer?.actualSpent ?? 0).toBe(expected.buffer);
        expect(s.trends.byCategory.buffer ?? 0).toBe(expected.buffer);
        expect(s.budget.totalSpent).toBe(expected.total);
        expect(s.budget.spendableSpent).toBe(expected.total);
        expect(s.trends.totalSpent).toBe(expected.total);
        expect(s.surplus.spent).toBe(expected.total);
        expect(s.pacing.spendableSpent).toBe(expected.total);
        return s;
    }

    it("counts the member's half of a partner's spend in an archived category", async () => {
        seed();
        await archive();
        await service.addExpense(
            spend(`${NOW}-20`, { payer_id: PARTNER, is_shared: true }),
        );
        await agree("personal", ME, { buffer: 50, total: 50 });
        const partner = await agree("personal", PARTNER, {
            buffer: 0,
            total: 50,
        });
        expect(rowsOf(partner.budget).fun).toEqual([800, 50]);

        // Combined: 50 in Fun and 50 in Buffer, once each
        const combined = await agree("household", ME, {
            buffer: 50,
            total: 100,
        });
        expect(rowsOf(combined.budget).fun).toEqual([800, 50]);
        expect(combined.trends.byCategory.fun).toBe(50);

        // The spend itself still says Fun
        const [expense] = await service.getExpenses();
        expect(expense.category_id).toBe("fun");
        expect(expense.partner_category_id ?? null).toBeNull();
    });

    it("counts their half of a spend in the partner's own category", async () => {
        seed({
            expenses: [
                spend(`${NOW}-02`, {
                    payer_id: PARTNER,
                    is_shared: true,
                    category_id: "pets",
                }),
            ],
        });
        await agree("personal", ME, { buffer: 50, total: 50 });
    });

    it("lets the category the member chose win", async () => {
        seed();
        await archive();
        await service.addExpense(
            spend(`${NOW}-20`, {
                payer_id: PARTNER,
                is_shared: true,
                partner_category_id: "food",
            }),
        );
        const s = await agree("personal", ME, { buffer: 0, total: 50 });
        expect(rowsOf(s.budget).food).toEqual([1200, 50]);
    });

    it("starts with the archive, not before", async () => {
        seed({
            expenses: [
                spend("2026-10-02", { payer_id: PARTNER, is_shared: true }),
                spend(`${NOW}-02`, { payer_id: PARTNER, is_shared: true }),
                spend(`${NEXT}-02`, { payer_id: PARTNER, is_shared: true }),
            ],
        });
        await openMonths(["2026-10", NOW, NEXT]);
        await archive();
        for (const month of ["2026-10", NOW]) {
            await agree("personal", ME, { month, buffer: 0, total: 50 });
        }
        await agree("personal", ME, { month: NEXT, buffer: 50, total: 50 });
    });

    it("splits a joint recurring item the same way", async () => {
        seed({
            recurringItems: [recurring({ owner_id: undefined, amount: 50 })],
        });
        await archive();
        expect((await service.getRecurringItems())[0].category_id).toBe("fun");
        await agree("personal", ME, { buffer: 25, total: 25 });
        await agree("personal", PARTNER, { buffer: 0, total: 25 });
        const combined = await agree("household", ME, {
            buffer: 25,
            total: 50,
        });
        expect(rowsOf(combined.budget).fun).toEqual([800, 25]);
    });

    it("still counts in the totals for a member with no Buffer", async () => {
        seed({
            categories: [
                category("food", "Food"),
                category("savings", "Savings", { group: "allocation" }),
                category("pets", "Pets", { member_id: PARTNER }),
            ],
            expenses: [
                spend(`${NOW}-02`, {
                    payer_id: PARTNER,
                    is_shared: true,
                    category_id: "pets",
                }),
            ],
        });
        const s = await screens(NOW, "personal", ME);
        expect(s.budget.spentWithoutBuffer).toBe(50);
        expect(s.budget.totalSpent).toBe(50);
        expect(s.trends.totalSpent).toBe(50);
        expect(s.surplus.spent).toBe(50);
    });
});

describe("recurring items", () => {
    it("asks for a replacement, then keeps past months", async () => {
        seed({ recurringItems: [recurring()] });
        await openMonths(["2026-10", NOW]);
        await expect(archive()).rejects.toThrow("Pick a category");
        await expect(archive("fun", "fun")).rejects.toThrow("Pick another");
        await expect(archive("fun", "pets")).rejects.toThrow("Pick another");
        expect(await planOf()).toEqual(PLAN);

        await archive("fun", "food");
        const [item] = await service.getRecurringItems();
        expect(item.category_id).toBe("food");
        expect(
            rowsOf((await screens("2026-10", "personal")).budget),
        ).toMatchObject({ fun: [800, 20], food: [1200, 0] });
        expect(rowsOf((await screens(NOW, "personal")).budget)).toMatchObject({
            food: [1200, 20],
        });
    });

    it("moves next month when the category stays this month", async () => {
        seed({
            expenses: [spend(`${NOW}-02`)],
            recurringItems: [recurring()],
        });
        await archive("fun", "food");
        const thisMonth = await screens(NOW, "personal");
        expect(rowsOf(thisMonth.budget).fun).toEqual([800, 120]);
        expect(thisMonth.trends.byCategory.fun).toBe(120);
        const nextMonth = await screens(NEXT, "personal");
        expect(rowsOf(nextMonth.budget).food).toEqual([1200, 20]);
        expect(nextMonth.trends.byCategory.food).toBe(20);
    });

    it("keeps each category through more than one change", async () => {
        seed({ recurringItems: [recurring()] });
        vi.setSystemTime(new Date("2026-09-10T04:00:00Z"));
        await service.updateRecurringItem("r-1", { category_id: "buffer" });
        vi.setSystemTime(new Date("2026-11-10T04:00:00Z"));
        await service.updateRecurringItem("r-1", { category_id: "food" });
        // A second change in the month replaces the first
        await service.updateRecurringItem("r-1", { category_id: "fun" });
        await archive("fun", "food");

        const where = async (month: string) => {
            const { trends } = await screens(month, "personal");
            return Object.keys(trends.byCategory).filter(
                (id) => trends.byCategory[id] > 0,
            );
        };
        expect(await where("2026-08")).toEqual(["fun"]);
        expect(await where("2026-09")).toEqual(["buffer"]);
        expect(await where("2026-10")).toEqual(["buffer"]);
        expect(await where("2026-11")).toEqual(["food"]);
    });

    it("lists only the member's own items that are still running", async () => {
        const items = [
            recurring(),
            recurring({ id: "partner", owner_id: PARTNER }),
            recurring({ id: "joint", owner_id: undefined }),
            recurring({ id: "ended", end_date: "2026-10-31" }),
            recurring({ id: "other", category_id: "food" }),
        ];
        seed({ recurringItems: items });
        const plan = planCategoryArchive({
            categoryId: "fun",
            memberId: ME,
            categories: await service.getCategories(),
            expenses: [],
            recurringItems: items,
        });
        expect(plan).toMatchObject({
            problem: null,
            fromMonth: NOW,
            startsThisMonth: true,
        });
        expect(plan.recurringItems.map((r) => r.id)).toEqual(["r-1"]);
        expect(plan.replacements.map((c) => c.id)).toEqual([
            "food",
            "savings",
            "buffer",
        ]);
    });
});

describe("what can't be archived", () => {
    it("refuses Buffer, a partner's category and a member with no Buffer", async () => {
        seed();
        await expect(archive("buffer")).rejects.toThrow("Buffer can't be");
        await expect(archive("pets")).rejects.toThrow("someone else");
        await expect(archive("gone")).rejects.toThrow("no longer exists");

        seed({ categories: [category("food", "Food")] });
        await expect(archive("food")).rejects.toThrow("Add a Buffer");
    });

    it("does nothing the second time", async () => {
        seed();
        const first = await archive();
        expect(await archive()).toEqual(first);
        expect(await planOf()).toEqual({
            food: 0.3,
            savings: 0.3,
            buffer: 0.4,
        });
    });
});

describe("restoring", () => {
    const restore = () =>
        service.restoreCategory({ category_id: "fun", member_id: ME });

    it("brings it back at 0% and keeps the months between", async () => {
        seed();
        await openMonths(["2026-10", NOW]);
        await archive();
        await service.addExpense(
            spend(`${NEXT}-02`, { payer_id: PARTNER, is_shared: true }),
        );
        vi.setSystemTime(new Date("2027-02-10T04:00:00Z"));
        await openMonths([NEXT, "2027-02"]);
        const between = [await everything(NOW), await everything(NEXT)];

        await restore();
        expect([await everything(NOW), await everything(NEXT)]).toEqual(
            between,
        );
        expect(await planOf()).toEqual({
            food: 0.3,
            savings: 0.3,
            buffer: 0.4,
            fun: 0,
        });
        expect(
            rowsOf(await service.getMonthlyBudget("2027-02", ME)),
        ).toMatchObject({ fun: [0, 0], buffer: [1600, 0] });
        const [fun] = (await service.getCategories()).filter(
            (c) => c.id === "fun",
        );
        expect(isCategoryArchived(fun, ME, NEXT)).toBe(true);
        expect(isCategoryArchived(fun, ME, "2027-02")).toBe(false);

        // And it can be archived again
        await archive();
        expect(
            getArchivedCategories(await service.getCategories(), ME),
        ).toEqual([expect.objectContaining({ id: "fun" })]);
    });

    it("undoes one from this month", async () => {
        seed();
        await openMonths([NOW]);
        await archive();
        await restore();
        await restore();
        expect(await planOf()).toMatchObject({ fun: 0, buffer: 0.4 });
        expect(rowsOf(await service.getMonthlyBudget(NOW, ME))).toMatchObject({
            fun: [0, 0],
            buffer: [1600, 0],
        });
        const fun = (await service.getCategories()).find(
            (c) => c.id === "fun",
        )!;
        expect(fun.archives).toEqual([]);
    });
});

describe("deleting", () => {
    it("only takes a category neither person used", async () => {
        seed();
        await service.addCategory({ name: "New", household_id: HH });
        const added = (await service.getCategories()).find(
            (c) => c.name === "New",
        )!;
        await savePlan({ ...PLAN, [added.id]: 0 });
        await openMonths([NOW]);
        expect(await service.getUnusedCategoryIds()).toEqual([
            "pets",
            added.id,
        ]);
        await expect(service.deleteCategory("fun")).rejects.toThrow(
            "used before",
        );
        await expect(service.deleteCategory("buffer")).rejects.toThrow(
            "Buffer can't be",
        );
        await service.deleteCategory(added.id);
        expect(await planOf()).toEqual(PLAN);
        expect(
            rowsOf(await service.getMonthlyBudget(NOW, ME)),
        ).not.toHaveProperty(added.id);
    });

    it.each<[string, () => void]>([
        [
            "a spend",
            () =>
                service.state.expenses.push(
                    spend("2025-01-01", { category_id: "pets" }),
                ),
        ],
        [
            "a partner's category on a spend",
            () =>
                service.state.expenses.push(
                    spend("2025-01-01", { partner_category_id: "pets" }),
                ),
        ],
        [
            "a recurring item",
            () =>
                service.state.recurringItems.push(
                    recurring({ category_id: "pets" }),
                ),
        ],
        [
            "a recurring item's past category",
            () =>
                service.state.recurringItems.push(
                    recurring({
                        past_categories: [
                            { category_id: "pets", before_month: "2026-05" },
                        ],
                    }),
                ),
        ],
        [
            "a saved month",
            () =>
                service.state.monthlyBudgetCategories.push({
                    id: "x",
                    monthly_budget_id: "x",
                    category_id: "pets",
                    percentage: 0.1,
                    allocated_amount: 400,
                }),
        ],
    ])("keeps one used by %s", async (_label, use) => {
        seed();
        use();
        expect(await service.getUnusedCategoryIds()).not.toContain("pets");
        await expect(service.deleteCategory("pets")).rejects.toThrow(
            "used before",
        );
    });
});
