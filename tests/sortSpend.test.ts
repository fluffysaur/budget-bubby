import { describe, expect, it } from "vitest";
import {
    decideSwipe,
    releaseVelocity,
    trackPoint,
    type SwipePoint,
} from "../src/lib/inbox/swipeDecision";
import {
    NO_SPLIT,
    applySplit,
    shareOf,
    stepPeople,
    withSplitNote,
} from "../src/lib/inbox/splitShare";
import {
    buildSortViews,
    cardAfter,
    groupSortViews,
    namesUsedBefore,
    orderViews,
    sortOrder,
    type SortViewInput,
} from "../src/lib/inbox/sortViews";
import { mockCategories } from "../src/data/mockSeedData";
import type { Expense, InboxItem } from "../src/types/finance";

const food = mockCategories.find((c) => c.name === "Food")!;

function item(over: Partial<InboxItem>): InboxItem {
    return {
        id: "a",
        household_id: "hh",
        member_id: "m1",
        merchant: "Zenith Trading",
        merchant_key: "zenith trading",
        amount: 12.6,
        currency: "SGD",
        captured_at: "2026-11-20T04:00:00Z",
        status: "pending",
        ...over,
    } as InboxItem;
}

function expense(over: Partial<Expense>): Expense {
    return {
        id: "e1",
        household_id: "hh",
        payer_id: "m1",
        category_id: food.id,
        item: "Lunch",
        amount: 12.6,
        date: "2026-11-20",
        is_shared: false,
        ...over,
    } as Expense;
}

function input(over: Partial<SortViewInput>): SortViewInput {
    return {
        items: [],
        categories: mockCategories,
        rules: [],
        expenses: [],
        cards: [],
        statements: [],
        drafts: {},
        pickedCards: {},
        newStatements: {},
        dismissed: {},
        savedHere: new Set(),
        defaultShared: false,
        today: "2026-11-20",
        ...over,
    };
}

describe("decideSwipe", () => {
    it("commits a long drag or a quick flick, either way", () => {
        expect(decideSwipe(120, 0)).toBe("right");
        expect(decideSwipe(-120, 0)).toBe("left");
        expect(decideSwipe(40, 0.9)).toBe("right");
    });

    it("springs back when short, or when flicked back", () => {
        expect(decideSwipe(60, 0.1)).toBeNull();
        expect(decideSwipe(10, 2)).toBeNull();
        expect(decideSwipe(200, -0.4)).toBeNull();
    });

    it("measures speed over the last few points only", () => {
        const points: SwipePoint[] = [];
        for (let i = 0; i < 20; i++)
            trackPoint(points, { t: i * 10, x: i < 14 ? 0 : (i - 13) * 10, y: 0 });
        const end = { t: 200, x: 70, y: 0 };
        expect(releaseVelocity(points, end).vx).toBeCloseTo(1);
        expect(releaseVelocity([], end)).toEqual({ vx: 0, vy: 0 });
    });
});

describe("split calculator", () => {
    const draft = {
        amount: 172.8,
        remarks: "With Kim",
        isShared: false,
        splitRatio: 0.5,
    };
    const label = (n: number) => `S$${n.toFixed(2)}`;
    const four = { people: 4, mine: 1 as const };

    it("rounds a share to the cent", () => {
        expect(shareOf(172.8, { people: 4, mine: 1 })).toBe(43.2);
        expect(shareOf(100, { people: 3, mine: 2 })).toBe(66.67);
        expect(shareOf(100, NO_SPLIT)).toBe(100);
    });

    it("notes the split above typed notes, and takes it off again", () => {
        const { split, patch } = applySplit(draft, NO_SPLIT, four, label);
        expect(patch).toEqual({
            amount: 43.2,
            remarks: "Split 4 ways from S$172.80\nWith Kim",
        });
        const back = applySplit(
            { ...draft, ...patch },
            split,
            NO_SPLIT,
            label,
        );
        expect(back.split).toEqual(NO_SPLIT);
        expect(back.patch).toMatchObject({
            amount: 172.8,
            remarks: "With Kim",
        });
        expect(withSplitNote("With Kim", null)).toBe("With Kim");
    });

    it("splits a corrected amount, and restores it", () => {
        const fixed = { ...draft, amount: 60 };
        const one = applySplit(fixed, NO_SPLIT, { people: 2, mine: 1 }, label);
        expect(one.patch.amount).toBe(30);
        const three = applySplit(
            { ...fixed, ...one.patch },
            one.split,
            { people: 3, mine: 1 },
            label,
        );
        expect(three.patch.amount).toBe(20);
        expect(
            applySplit(fixed, three.split, NO_SPLIT, label).patch.amount,
        ).toBe(60);
    });

    it("marks it Shared when paying for two, and back", () => {
        const start = applySplit(draft, NO_SPLIT, four, label);
        const two = applySplit(draft, start.split, { ...four, mine: 2 }, label);
        expect(two.patch).toMatchObject({
            amount: 86.4,
            isShared: true,
            splitRatio: 0.5,
        });
        expect(
            applySplit(draft, two.split, four, label).patch.isShared,
        ).toBe(false);
    });

    it("leaves a Shared purchase Shared after adding and removing a person", () => {
        const shared = { ...draft, isShared: true, splitRatio: 0.3 };
        const more = stepPeople(NO_SPLIT, 1, true);
        const on = applySplit(shared, NO_SPLIT, more, label);
        const off = applySplit(
            { ...shared, ...on.patch },
            on.split,
            stepPeople(on.split, -1, true),
            label,
        );
        expect(off.patch).toMatchObject({ isShared: true, splitRatio: 0.3 });
    });

    it("stays within 1 to 20 people and starts at two shares when Shared", () => {
        expect(stepPeople(NO_SPLIT, -1, false)).toEqual(NO_SPLIT);
        expect(stepPeople({ people: 20, mine: 1 }, 1, false).people).toBe(20);
        expect(stepPeople(NO_SPLIT, 1, true)).toEqual({ people: 2, mine: 2 });
        expect(stepPeople({ people: 2, mine: 2 }, -1, true)).toEqual(NO_SPLIT);
    });
});

describe("sort views", () => {
    const later = item({
        id: "later",
        merchant: "Gojek",
        merchant_key: "gojek",
        amount: 14.7,
        captured_at: "2026-11-20T05:01:00Z",
    });
    const earlier = { ...later, id: "earlier", captured_at: "2026-11-20T05:00:00Z" };

    it("says what stops an item from saving", () => {
        const blockers = buildSortViews(
            input({
                items: [
                    item({ id: "cat" }),
                    item({ id: "rate", currency: "XYZ", amount: 7 }),
                    item({ id: "zero", amount: 0 }),
                    item({ id: "bill", kind: "card_payment", amount: 9 }),
                ],
            }),
        ).map((v) => [v.item.id, v.blocker]);
        expect(blockers).toEqual([
            ["cat", "category"],
            ["rate", "rate"],
            ["zero", "amount"],
            ["bill", "card"],
        ]);
    });

    it("pairs a purchase captured twice under the later one", () => {
        for (const items of [
            [later, earlier],
            [earlier, later],
        ]) {
            const views = buildSortViews(input({ items }));
            expect(views).toHaveLength(1);
            expect(views[0].item.id).toBe("later");
            expect(views[0].duplicate).toMatchObject({
                kind: "captured",
                view: { item: { id: "earlier" } },
            });
        }
    });

    it("never pairs bill payments: two cards can be paid the same amount", () => {
        const items = [later, earlier].map((i) => ({
            ...i,
            kind: "card_payment" as const,
        }));
        const views = buildSortViews(input({ items }));
        expect(views).toHaveLength(2);
        expect(views.some((v) => v.duplicate)).toBe(false);
    });

    it("stops pairing once both are kept, and pairs again on undo", () => {
        const kept = { later: true, earlier: true };
        const saved = [later, earlier].map((i) => ({
            ...i,
            duplicate_dismissed: true,
        }));
        const items = [later, earlier];
        expect(buildSortViews(input({ items, dismissed: kept }))).toHaveLength(2);
        expect(buildSortViews(input({ items: saved }))).toHaveLength(2);
        expect(
            buildSortViews(
                input({
                    items: saved,
                    dismissed: { later: false, earlier: false },
                }),
            ),
        ).toHaveLength(1);
    });

    it("finds a logged expense, but not one saved from this sheet", () => {
        const items = [item({})];
        const expenses = [expense({})];
        const [view] = buildSortViews(input({ items, expenses }));
        expect(view.duplicate).toMatchObject({
            kind: "logged",
            expense: { id: "e1" },
        });
        const [own] = buildSortViews(
            input({ items, expenses, savedHere: new Set(["e1"]) }),
        );
        expect(own.duplicate).toBeUndefined();
    });

    it("orders duplicates, then needs, then ready, and holds that order", () => {
        const ready = item({
            id: "ready",
            merchant_key: "known",
            merchant: "Known",
            amount: 3,
        });
        const base = input({
            items: [ready, item({ id: "needs" }), later, earlier],
            rules: [
                {
                    id: "r",
                    merchant_key: "known",
                    action: "categorise",
                    category_id: food.id,
                    hit_count: 1,
                },
            ],
        });
        const views = buildSortViews(base);
        const groups = groupSortViews(views);
        expect(groups.map((g) => g.id)).toEqual([
            "duplicates",
            "needs",
            "ready",
        ]);
        const order = sortOrder(groups);
        expect(order).toEqual(["later", "earlier", "needs", "ready"]);

        const deck = orderViews(views, order);
        expect(deck.map((v) => v.item.id)).toEqual(["later", "needs", "ready"]);
        expect(cardAfter(deck, "later")?.item.id).toBe("needs");
        expect(cardAfter(deck, "ready")?.item.id).toBe("later");
        expect(cardAfter([deck[0]], "later")).toBeUndefined();
    });

    it("suggests names used before at the merchant, newest first", () => {
        const past = (id: string, at: string, over = {}) =>
            item({ id, captured_at: at, expense_id: id, ...over });
        const names = namesUsedBefore(
            item({}),
            "Zenith Trading",
            [
                past("old", "2026-10-01T00:00:00Z"),
                past("new", "2026-11-01T00:00:00Z"),
                past("same", "2026-11-02T00:00:00Z"),
                past("other", "2026-11-03T00:00:00Z", { merchant_key: "x" }),
            ],
            [
                expense({ id: "old", item: "Cables" }),
                expense({ id: "new", item: "Desk lamp" }),
                expense({ id: "same", item: "desk lamp " }),
                expense({ id: "other", item: "Nope" }),
            ],
        );
        expect(names).toEqual(["desk lamp", "Cables"]);
        expect(namesUsedBefore(item({}), "Lamp", [], [])).toEqual([
            "Zenith Trading",
        ]);
    });
});
