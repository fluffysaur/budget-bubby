/** Sorting your half of shared spends, in the demo store (#514). */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockFinanceService as service } from "../src/services/mockFinanceService";
import "../src/services/financeService"; // before the queue, which it registers with
import * as queue from "../src/services/offlineSyncQueue";
import { MOCK_CURRENT_MEMBER_ID } from "../src/services/inbox/mockInboxStore";
import {
    addHalvesToSummary,
    categoriesToAskAbout,
    findHalvesToSort,
    getHalfChoices,
    HalfActionError,
    supportsYourHalf,
} from "../src/lib/inbox/yourHalf";
import {
    getExpenseCategoryForMember,
    getExpenseCategoryShares,
} from "../src/lib/financialFormulas";
import { withoutUntouchedPartnerCategory } from "../src/lib/expenseFormDraft";
import type {
    Category,
    CreateExpenseInput,
    Expense,
    HouseholdMember,
    InboxItem,
} from "../src/types/finance";

// The demo is signed in as ME
const ME = MOCK_CURRENT_MEMBER_ID;
const PARTNER = "mem-partner";
const LIVE = "2026-11-10T00:00:00.000Z";
const NOW = "2026-11-15T04:00:00.000Z";

const category = (
    id: string,
    member_id: string | null = null,
    extra: Partial<Category> = {},
): Category => ({
    id,
    household_id: "hh",
    member_id,
    name: id[0].toUpperCase() + id.slice(1),
    color: "#000000",
    icon: "tag",
    is_system: false,
    group: "spendable",
    ...extra,
});
const member = (id: string): HouseholdMember => ({
    id,
    household_id: "hh",
    display_name: id,
    role: "member",
    shared_sort_since: LIVE,
});

const state = () =>
    (
        service as unknown as {
            ctx: { state: import("../src/data/mockSeedData").MockSeedDataset };
        }
    ).ctx.state;

beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(NOW));
    service.resetData();
    Object.assign(state(), {
        members: [member(ME), member(PARTNER)],
        categories: [
            category("food"),
            category("fun", ME),
            category("treats", ME),
            category("buffer"),
            category("hobbies", PARTNER),
            category("pets", PARTNER),
        ],
        expenses: [],
        monthlyBudgets: [],
        sharedCategoryRules: [],
    });
});
afterEach(() => {
    queue.setNetworkOverride(null);
    queue.clearPendingMutations();
    vi.useRealTimers();
});

const spend = (extra: Partial<CreateExpenseInput> = {}): CreateExpenseInput => ({
    household_id: "hh",
    payer_id: PARTNER,
    category_id: "hobbies",
    partner_category_id: null,
    date: "2026-11-15",
    time: "12:00",
    item: "Demo",
    amount: 30,
    is_shared: true,
    split_ratio: 0.5,
    ...extra,
});
const add = (extra?: Partial<CreateExpenseInput>) =>
    service.addExpense(spend(extra));
const stored = (id: string) => state().expenses.find((e) => e.id === id)!;
const waiting = (memberId = ME) =>
    findHalvesToSort(
        state().expenses,
        state().categories,
        state().members.find((m) => m.id === memberId),
    ).map((e) => e.id);
const sort = (expense_id: string, category_id: string | null) =>
    service.sortSharedHalf({ expense_id, member_id: ME, category_id });
const always = (source_category_id: string, category_id: string) =>
    service.setSharedCategoryRule({
        member_id: ME,
        source_category_id,
        category_id,
    });

describe("which spends ask", () => {
    it("asks the member who didn't pay, never the payer", async () => {
        const { id } = await add();
        expect(waiting()).toEqual([id]);
        expect(waiting(PARTNER)).toEqual([]);
    });

    it.each([
        ["in a category I have", { category_id: "food" }],
        ["uncategorised", { category_id: null }],
        ["not shared", { is_shared: false }],
        ["paid from a goal", { goal_id: "g1" }],
        ["mine", { payer_id: ME, category_id: "fun" }],
        ["given My Category by the payer", { partner_category_id: "treats" }],
    ])("leaves out a spend that is %s", async (_name, extra) => {
        await add(extra);
        expect(waiting()).toEqual([]);
    });

    it("asks about any month, and only spends logged since going live", async () => {
        const old = await add({ date: "2026-08-03" });
        expect(waiting()).toEqual([old.id]);
        stored(old.id).created_at = "2026-11-09T23:59:59.000Z";
        expect(waiting()).toEqual([]);
        // As PostgREST writes it
        stored(old.id).created_at = "2026-11-10T08:00:00.5+08:00";
        expect(waiting()).toEqual([old.id]);
    });

    it("asks about a shared category from the month I archived it", async () => {
        const food = state().categories.find((c) => c.id === "food")!;
        food.archives = [
            { member_id: ME, category_id: "food", from_month: "2026-11", restored_month: null, percentage: 0 },
        ];
        await add({ category_id: "food", date: "2026-10-31" });
        const after = await add({ category_id: "food", date: "2026-11-01" });
        expect(waiting()).toEqual([after.id]);
    });

    it("has nothing before the migration", async () => {
        await add();
        delete state().members[0].shared_sort_since;
        expect(waiting()).toEqual([]);
        expect(supportsYourHalf(state().members[0])).toBe(false);
        expect(supportsYourHalf(null)).toBe(false);
    });

    it("fetches every spend it may ask about, and few others", async () => {
        const { id } = await add();
        await add({ category_id: "food" });
        expect(categoriesToAskAbout(state().categories, ME)).toEqual([
            "hobbies",
            "pets",
        ]);
        const rows = await service.getUnsortedHalves({
            member_id: ME,
            since: LIVE,
            category_ids: ["hobbies", "pets"],
        });
        expect(rows.map((e) => e.id)).toEqual([id]);
    });

    it("counts my half in Buffer until it is sorted", async () => {
        const { id } = await add({ amount: 30, split_ratio: 0.4 });
        const { categories } = state();
        expect(getExpenseCategoryForMember(stored(id), ME, categories)).toBe(
            "buffer",
        );
        expect(
            getExpenseCategoryShares(stored(id), categories, ME, "household"),
        ).toEqual([
            { categoryId: "hobbies", amount: 18 },
            { categoryId: "buffer", amount: 12 },
        ]);
        await sort(id, "fun");
        expect(getExpenseCategoryForMember(stored(id), ME, categories)).toBe(
            "fun",
        );
    });
});

describe("sorting one", () => {
    it("changes only my half", async () => {
        const { id } = await add();
        const before = { ...stored(id) };
        const saved = await sort(id, "fun");
        expect(saved).toEqual({
            ...before,
            partner_category_id: "fun",
            partner_category_origin: "member",
        });
        expect(waiting()).toEqual([]);
    });

    it("keeps it in Buffer for good, and can undo that", async () => {
        const { id } = await add();
        const { buffer, categories } = getHalfChoices(
            stored(id),
            ME,
            state().categories,
        );
        expect(categories.map((c) => c.id)).toEqual(["food", "fun", "treats"]);
        await sort(id, buffer!.id);
        expect(waiting()).toEqual([]);
        await sort(id, null);
        expect(waiting()).toEqual([id]);
        expect(stored(id)).not.toHaveProperty("partner_category_origin");
    });

    it("has no Buffer to keep it in when there is none", async () => {
        const { id } = await add();
        state().categories = state().categories.filter((c) => c.id !== "buffer");
        expect(
            getHalfChoices(stored(id), ME, state().categories).buffer,
        ).toBeNull();
        expect(waiting()).toEqual([id]);
    });

    it("refuses what isn't mine", async () => {
        const { id } = await add();
        await expect(sort(id, "pets")).rejects.toThrow(/your own categories/);
        await expect(
            service.sortSharedHalf({
                expense_id: id,
                member_id: PARTNER,
                category_id: "pets",
            }),
        ).rejects.toMatchObject({ problem: "no_half_to_sort" });
        await expect(sort("gone", "fun")).rejects.toMatchObject({
            problem: "expense_not_found",
        });
        expect(stored(id).partner_category_id).toBeNull();
    });
});

describe("the payer's later edits", () => {
    /** As the form saves: everything, from what the screen had loaded. */
    const save = (opened: Expense, changes: Partial<CreateExpenseInput>) =>
        service.updateExpense(
            opened.id,
            withoutUntouchedPartnerCategory(
                {
                    ...spend(),
                    partner_category_id: opened.partner_category_id,
                    ...changes,
                },
                opened,
            ),
        );

    it("keep my choice, even from a screen that never saw it", async () => {
        const opened = await add();
        await sort(opened.id, "fun");
        await save(opened, { amount: 50, category_id: "pets" });
        expect(stored(opened.id)).toMatchObject({
            amount: 50,
            category_id: "pets",
            partner_category_id: "fun",
        });
        // A screen that knows an older choice
        await sort(opened.id, "treats");
        await save(
            { ...opened, partner_category_id: "fun" },
            { item: "Renamed" },
        );
        expect(stored(opened.id).partner_category_id).toBe("treats");
    });

    it("clear it when sharing is turned off, so sharing again asks", async () => {
        const opened = await add();
        await sort(opened.id, "fun");
        await save(opened, { is_shared: false });
        expect(stored(opened.id).partner_category_id).toBeNull();
        await save(opened, { is_shared: true });
        expect(waiting()).toEqual([opened.id]);
    });

    it("drop it when I become the one who paid", async () => {
        const opened = await add();
        await sort(opened.id, "fun");
        await save(opened, { payer_id: ME });
        expect(stored(opened.id).partner_category_id).toBeNull();
    });

    it("can't replace the other member's choice when I am the payer", async () => {
        const { id } = await add({ payer_id: ME, category_id: "fun" });
        await service.sortSharedHalf({
            expense_id: id,
            member_id: PARTNER,
            category_id: "pets",
        });
        for (const stale of [null, "hobbies"]) {
            await service.updateExpense(id, { partner_category_id: stale });
            expect(stored(id).partner_category_id).toBe("pets");
        }
        // One I set for them myself stays mine to change
        const own = await add({
            payer_id: ME,
            category_id: "fun",
            partner_category_id: "hobbies",
        });
        await service.updateExpense(own.id, { partner_category_id: null });
        expect(stored(own.id).partner_category_id).toBeNull();
    });

    it("let My Category change my choice later", async () => {
        const { id } = await add();
        await sort(id, "fun");
        await service.updateExpense(id, { partner_category_id: "treats" });
        expect(stored(id)).toMatchObject({
            partner_category_id: "treats",
            partner_category_origin: "member",
        });
    });
});

describe("withoutUntouchedPartnerCategory", () => {
    it("sends My Category only when it was changed", () => {
        const opened = { partner_category_id: "fun" };
        expect(
            withoutUntouchedPartnerCategory(
                { amount: 1, partner_category_id: "fun" },
                opened,
            ),
        ).toEqual({ amount: 1 });
        expect(
            withoutUntouchedPartnerCategory(
                { partner_category_id: null },
                { partner_category_id: undefined },
            ),
        ).toEqual({});
        for (const changed of ["treats", null]) {
            expect(
                withoutUntouchedPartnerCategory(
                    { partner_category_id: changed },
                    opened,
                ),
            ).toEqual({ partner_category_id: changed });
        }
    });
});

describe("a remembered choice", () => {
    it("sorts what waits in that category, and nothing already sorted", async () => {
        const [a, b, kept, other] = [
            await add(),
            await add({ date: "2026-09-01" }),
            await add(),
            await add({ category_id: "pets" }),
        ];
        await sort(kept.id, "buffer");
        const sorted = await always("hobbies", "fun");
        expect([...sorted].sort()).toEqual([a.id, b.id].sort());
        expect(stored(a.id).partner_category_id).toBe("fun");
        expect(stored(kept.id).partner_category_id).toBe("buffer");
        expect(waiting()).toEqual([other.id]);
    });

    it("leaves spends from before going live alone", async () => {
        const { id } = await add();
        stored(id).created_at = "2026-11-01T00:00:00.000Z";
        expect(await always("hobbies", "fun")).toEqual([]);
        expect(stored(id).partner_category_id).toBeNull();
    });

    it("fills in later spends: single, bulk and from Sort", async () => {
        await always("hobbies", "fun");
        const one = await add();
        const [two] = await service.bulkAddExpenses([spend()]);
        const item = {
            id: "x1",
            household_id: "hh",
            member_id: ME,
            source: "wallet",
            merchant: "Demo",
            merchant_key: "demo",
            amount: 30,
            currency: "SGD",
            captured_at: NOW,
            status: "pending",
        } as unknown as InboxItem;
        service.inbox.setItems([item]);
        const three = await service.confirmInboxItem("x1", spend());
        for (const id of [one.id, two.id, three]) {
            expect(stored(id)).toMatchObject({
                partner_category_id: "fun",
                partner_category_origin: "rule",
            });
        }
        expect(waiting()).toEqual([]);
        // What it filled in isn't taken for an edit
        await service.undoInboxItem("x1");
        expect(stored(three)).toBeUndefined();
    });

    it.each([
        ["one picked on purpose", { partner_category_id: "treats" }, "treats"],
        ["a goal spend", { goal_id: "g1" }, null],
        ["a personal spend", { is_shared: false }, null],
        ["my own spend", { payer_id: ME }, null],
    ])("leaves %s alone", async (_name, extra, expected) => {
        await always("hobbies", "fun");
        const { id } = await add(extra);
        expect(stored(id).partner_category_id).toBe(expected);
    });

    it("stops while its category is archived, and goes when it is deleted", async () => {
        await always("hobbies", "fun");
        await always("pets", "treats");
        const fun = state().categories.find((c) => c.id === "fun")!;
        fun.archives = [
            { member_id: ME, category_id: "fun", from_month: "2026-11", restored_month: null, percentage: 0 },
        ];
        const { id } = await add();
        expect(waiting()).toEqual([id]);

        expect(await service.getUnusedCategoryIds()).toContain("treats");
        await service.deleteCategory("treats");
        expect(
            (await service.getSharedCategoryRules(ME)).map(
                (r) => r.source_category_id,
            ),
        ).toEqual(["hobbies"]);
    });

    it("can be listed, changed and cleared, per member", async () => {
        await always("hobbies", "fun");
        await always("hobbies", "treats");
        expect(await service.getSharedCategoryRules(ME)).toMatchObject([
            { source_category_id: "hobbies", category_id: "treats" },
        ]);
        expect(await service.getSharedCategoryRules(PARTNER)).toEqual([]);
        const sorted = await add();
        await service.deleteSharedCategoryRule({
            member_id: ME,
            source_category_id: "hobbies",
        });
        const next = await add();
        expect(waiting()).toEqual([next.id]);
        expect(stored(sorted.id).partner_category_id).toBe("treats");
    });

    it("refuses a category that isn't mine or is the same one", async () => {
        await expect(always("hobbies", "pets")).rejects.toBeInstanceOf(
            HalfActionError,
        );
        await expect(always("food", "food")).rejects.toThrow();
        await expect(always("gone", "fun")).rejects.toMatchObject({
            problem: "category_not_found",
        });
    });

    it("follows the spend's category until I choose myself", async () => {
        await always("hobbies", "fun");
        // Moved into a remembered category
        const { id } = await add({ category_id: "food" });
        await service.updateExpense(id, { category_id: "hobbies" });
        expect(stored(id).partner_category_id).toBe("fun");
        // And out again: the rule was never about Food, or Pets
        await service.updateExpense(id, { category_id: "food" });
        expect(stored(id).partner_category_id).toBeNull();
        await service.updateExpense(id, { category_id: "pets" });
        expect(waiting()).toEqual([id]);
        // Undoing a filled-in one asks, instead of filling it in again
        await service.updateExpense(id, { category_id: "hobbies" });
        await sort(id, null);
        await service.updateExpense(id, { amount: 99 });
        expect(waiting()).toEqual([id]);
    });
});

describe("offline", () => {
    it("queues a choice and a rule, keeping only the latest", async () => {
        const { id } = await add();
        queue.setNetworkOverride(false);
        const half = { expense_id: id, member_id: ME };
        await queue.sortSharedHalf({ ...half, category_id: "fun" });
        await queue.sortSharedHalf({ ...half, category_id: "treats" });
        const rule = { member_id: ME, source_category_id: "hobbies" };
        await queue.setSharedCategoryRule({ ...rule, category_id: "fun" });
        await queue.deleteSharedCategoryRule(rule);
        expect(
            queue.getPendingMutations().map((m) => [m.type, m.payload]),
        ).toEqual([
            ["sortSharedHalf", { ...half, category_id: "treats" }],
            ["deleteSharedCategoryRule", rule],
        ]);

        const target = {
            sortSharedHalf: vi.fn(async () => ({}) as Expense),
            deleteSharedCategoryRule: vi.fn(async () => {}),
        };
        expect(await queue.flushOutbox(target)).toEqual({
            processed: 2,
            errors: 0,
        });
        expect(target.sortSharedHalf).toHaveBeenCalledWith({
            ...half,
            category_id: "treats",
        });
    });

    it("lets go of a choice for a spend that is gone", async () => {
        queue.enqueueMutation("sortSharedHalf", {
            expense_id: "gone",
            member_id: ME,
            category_id: "fun",
        });
        const sortSharedHalf = vi
            .fn()
            .mockRejectedValue(new HalfActionError("expense_not_found"));
        await queue.flushOutbox({ sortSharedHalf });
        expect(queue.getPendingMutations()).toEqual([]);
    });
});

describe("addHalvesToSummary", () => {
    const captures = {
        available: true,
        pendingCount: 2,
        pendingTotalSgd: 10,
        oldestCapturedAt: "2026-11-14T00:00:00.000Z",
    };

    it("adds their number and my share", async () => {
        await add({ amount: 30, split_ratio: 0.4 });
        const halves = findHalvesToSort(
            state().expenses,
            state().categories,
            state().members[0],
        );
        expect(addHalvesToSummary(captures, halves, ME)).toEqual({
            ...captures,
            pendingCount: 3,
            pendingTotalSgd: 22,
        });
        expect(addHalvesToSummary(captures, [], ME)).toBe(captures);
    });
});
