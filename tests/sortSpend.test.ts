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
import { normalizeMerchant } from "../src/lib/capture/merchant";
import type {
    CreditCard,
    CreditCardStatement,
    Expense,
    InboxItem,
    MerchantRule,
    RecurringItem,
} from "../src/types/finance";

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
        kinds: {},
        newStatements: {},
        dismissed: {},
        savedHere: new Set(),
        defaultShared: false,
        canShare: true,
        recurringItems: [],
        confirmed: [],
        today: "2026-11-20",
        ...over,
    };
}

describe("recurring items", () => {
    const fun = mockCategories.find((c) => c.name === "Lifestyle")!;
    const netflix: RecurringItem = {
        id: "r-netflix",
        household_id: "hh",
        owner_id: "joint",
        type: "subscription",
        name: "Netflix Premium",
        amount: 20,
        frequency: "monthly",
        due_day: 20,
        category_id: fun.id,
        monthly_amortized_amount: 20,
    };
    const charge = item({
        id: "n",
        merchant: "Netflix.com",
        merchant_key: "netflix com",
        amount: 22,
        captured_at: "2026-11-20T04:00:00Z",
    });
    const view = (over: Partial<SortViewInput> = {}) =>
        buildSortViews(
            input({ items: [charge], recurringItems: [netflix], ...over }),
        )[0];

    it("links the likely item, with its category and sharing", () => {
        const linked = view();
        expect(linked.paysFor).toEqual({ item: netflix, dueOn: "2026-11-20" });
        expect(linked.draft).toMatchObject({
            categoryId: fun.id,
            isShared: true,
            recurringItemId: "r-netflix",
        });
        expect(linked.blocker).toBeNull();
        expect(view({ canShare: false }).draft.isShared).toBe(false);
    });

    it("counts insurance as answered without a category", () => {
        const shield: RecurringItem = {
            ...netflix,
            id: "r-life",
            type: "insurance",
            name: "Netflix Insurance",
            category_id: null,
        };
        const linked = view({ recurringItems: [shield] });
        expect(linked.draft.categoryId).toBe(linked.unlinked?.categoryId);
        expect(linked.blocker).toBeNull();
    });

    it("asks when it could be one of several, until one is answered", () => {
        const twin = { ...netflix, id: "r-two", name: "Netflix Kids" };
        const both = { recurringItems: [netflix, twin] };
        const unclear = view(both);
        expect(unclear.payOptions?.map((o) => o.item.id)).toEqual([
            "r-two",
            "r-netflix",
        ]);
        expect(unclear.draft.categoryId).toBe("");
        expect(unclear.blocker).toBe("category");

        const answered = (patch: object) =>
            view({
                ...both,
                drafts: { n: { ...unclear.draft, ...patch } },
            });
        const byItem = answered({ recurringItemId: "r-two" });
        expect(byItem.paysFor?.item.id).toBe("r-two");
        expect(byItem.blocker).toBeNull();
        const byCategory = answered({ categoryId: food.id });
        expect(byCategory.payOptions).toBeUndefined();
        expect(byCategory.paysFor).toBeUndefined();
        expect(byCategory.blocker).toBeNull();
    });

    it("drops the link when its item is gone or a goal pays", () => {
        const { draft } = view();
        const drafts = { n: { ...draft, categoryId: "" } };
        expect(view({ drafts, recurringItems: [] }).blocker).toBe("category");
        expect(
            view({
                drafts: {
                    n: { ...draft, isGoalSpend: true, selectedGoalId: "g" },
                },
            }).paysFor,
        ).toBeUndefined();
    });
});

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
            trackPoint(points, {
                t: i * 10,
                x: i < 14 ? 0 : (i - 13) * 10,
                y: 0,
            });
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
        const back = applySplit({ ...draft, ...patch }, split, NO_SPLIT, label);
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
        expect(applySplit(draft, two.split, four, label).patch.isShared).toBe(
            false,
        );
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
    const earlier = {
        ...later,
        id: "earlier",
        captured_at: "2026-11-20T05:00:00Z",
    };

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
        expect(buildSortViews(input({ items, dismissed: kept }))).toHaveLength(
            2,
        );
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

    it("never suggests a category the payer archived (#513)", () => {
        const archived = mockCategories.map((c) =>
            c.id === food.id
                ? {
                      ...c,
                      archives: [
                          {
                              category_id: food.id,
                              member_id: "m1",
                              from_month: "2026-12",
                              restored_month: null,
                              percentage: 0.2,
                          },
                      ],
                  }
                : c,
        );
        const rules = [
            {
                id: "rule",
                merchant_key: "zenith trading",
                action: "categorise",
                category_id: food.id,
            } as MerchantRule,
        ];
        const guessFor = (member_id: string, categories = archived) =>
            buildSortViews(
                input({
                    items: [
                        item({ member_id, suggested_category_id: food.id }),
                    ],
                    categories,
                    rules,
                }),
            )[0].draft.categoryId;
        expect(guessFor("m1", mockCategories)).toBe(food.id);
        expect(guessFor("m1")).not.toBe(food.id);
        // Still right for the other person
        expect(guessFor("m2")).toBe(food.id);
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

describe("Paying a card?", () => {
    const card = (over: Partial<CreditCard>): CreditCard =>
        ({
            id: "citi",
            household_id: "hh",
            owner_id: "m1",
            name: "Citi Rewards",
            bank: "Citibank",
            last4: "1234",
            billing_day: 25,
            due_day: 5,
            is_active: true,
            ...over,
        }) as CreditCard;
    const citi = card({});
    const miles = card({ id: "miles", name: "Citi Miles", last4: "5678" });
    const uob = card({ id: "uob", name: "UOB One", bank: "UOB", last4: null });
    const owes = (cardId: string, amount: number): CreditCardStatement =>
        ({
            id: `s-${cardId}`,
            card_id: cardId,
            household_id: "hh",
            month: "2026-10",
            statement_amount: amount,
            due_date: "2026-11-05",
            is_paid: false,
        }) as CreditCardStatement;
    const transfer = (merchant: string, over: Partial<InboxItem> = {}) =>
        item({
            merchant,
            merchant_key: normalizeMerchant(merchant),
            amount: 500,
            source: "bank",
            card_name: "OCBC",
            kind: "expense",
            captured_kind: "expense",
            ...over,
        });
    const viewOf = (over: Partial<SortViewInput>) =>
        buildSortViews(input({ cards: [citi, uob], ...over }))[0];
    const rule = (over: Partial<MerchantRule>): MerchantRule => ({
        id: "r",
        merchant_key: "citibank na",
        action: "categorise",
        category_id: food.id,
        hit_count: 1,
        ...over,
    });

    it.each([
        ["Citibank Na", "bank"],
        ["Citibank (Acct Ending 1234)", "bank"],
        ["Citibank Singapore Ltd Cards Centre", "bank"],
        ["Citibank UEN 00000000A", "bank"],
        ["American Express", "card"],
        ["AXS Pte Ltd", "biller"],
        ["CardUp", "biller"],
    ])("asks about %s", (merchant, kind) => {
        const view = viewOf({ items: [transfer(merchant)] });
        expect(view.blocker).toBe("kind");
        expect(view.hint?.kind).toBe(kind);
    });

    it.each([
        ["a shop at a bank's building", transfer("UOB Plaza Cafe")],
        ["a person", transfer("Jordan Test")],
        ["an alert that names no payee", transfer("OCBC alert")],
        ["a bank whose cards you don't have", transfer("HSBC")],
        ["a phone tap", transfer("Citibank Na", { source: "wallet" })],
        ["another currency", transfer("Citibank Na", { currency: "USD" })],
        [
            "anything before the migration",
            transfer("Citibank Na", { captured_kind: undefined }),
        ],
    ])("doesn't ask about %s", (_, it_) => {
        expect(viewOf({ items: [it_] }).hint).toBeUndefined();
    });

    it("asks when an unknown payee gets exactly what a card owes", () => {
        const statements = [owes("citi", 500), owes("uob", 80)];
        const items = [transfer("Jordan Test")];
        expect(viewOf({ items, statements }).hint).toEqual({
            kind: "amount",
            card: citi,
        });
        // Not a cent off, not two cards, and not a shop you know
        const off = [{ ...items[0], amount: 499.99 }];
        expect(viewOf({ items: off, statements }).hint).toBeUndefined();
        const both = [owes("citi", 500), owes("uob", 500)];
        expect(viewOf({ items, statements: both }).hint).toBeUndefined();
        const rules = [rule({ merchant_key: "jordan test" })];
        expect(viewOf({ items, statements, rules }).hint).toBeUndefined();
    });

    it("turns into the bill card once answered, and back", () => {
        const items = [transfer("Citibank Na")];
        const statements = [owes("citi", 842.5)];
        const paid = viewOf({
            items,
            statements,
            kinds: { a: "card_payment" },
        });
        // By payee: `card_name` is the bank that paid
        expect(paid.payment?.card?.id).toBe("citi");
        expect(paid.payment?.plan).toMatchObject({
            outcome: "partial",
            left: 342.5,
        });
        expect(paid.blocker).toBeNull();
        // The same once saved and undone, when `kind` is already corrected
        const ocbc = card({ id: "ocbc", name: "OCBC 365", bank: "OCBC" });
        const undone = viewOf({
            cards: [citi, ocbc],
            items: [{ ...items[0], kind: "card_payment" }],
        });
        expect(undone.payment?.card?.id).toBe("citi");
        const spend = viewOf({ items, statements, kinds: { a: "expense" } });
        expect(spend.payment).toBeUndefined();
        expect(spend.blocker).toBe("category");
    });

    it("lets a captured card payment be a spend", () => {
        const items = [
            transfer("Citi Rewards", {
                kind: "card_payment",
                captured_kind: "card_payment",
            }),
        ];
        expect(viewOf({ items }).payment).toBeDefined();
        expect(viewOf({ items, kinds: { a: "expense" } }).blocker).toBe(
            "category",
        );
    });

    it("asks which card, and offers the one that owes the same", () => {
        const items = [transfer("Citibank Na")];
        const kinds = { a: "card_payment" as const };
        const cards = [citi, miles];
        const unsure = viewOf({ items, kinds, cards });
        expect(unsure.blocker).toBe("card");
        expect(unsure.payment?.match.status).toBe("ambiguous");
        const guessed = viewOf({
            items,
            kinds,
            cards,
            statements: [owes("miles", 500)],
        });
        expect(guessed.payment).toMatchObject({
            card: { id: "miles" },
            isGuess: true,
        });
        const picked = viewOf({
            items,
            kinds,
            cards,
            statements: [owes("miles", 500)],
            pickedCards: { a: "citi" },
        });
        expect(picked.payment).toMatchObject({
            card: { id: "citi" },
            isGuess: false,
        });
    });

    it("remembers the answer per payee, but always asks about AXS", () => {
        const items = [transfer("Citibank Na")];
        const payment = rule({ action: "card_payment", category_id: null });
        expect(viewOf({ items, rules: [payment] }).payment).toBeDefined();
        const spend = viewOf({ items, rules: [rule({ is_spend: true })] });
        expect(spend.hint).toBeUndefined();
        expect(spend.payment).toBeUndefined();
        // Saved as a spend before anyone was asked: that is not an answer
        expect(viewOf({ items, rules: [rule({})] }).blocker).toBe("kind");
        const axs = [transfer("AXS")];
        for (const r of [payment, rule({ is_spend: true })])
            expect(
                viewOf({ items: axs, rules: [{ ...r, merchant_key: "axs" }] })
                    .blocker,
            ).toBe("kind");
    });

    it("pairs the paying bank's alert with the card's own alert", () => {
        const received = transfer("Citibank card", {
            id: "b",
            source: "card",
            kind: "card_payment",
            captured_kind: "card_payment",
            captured_at: "2026-11-20T04:06:00Z",
        });
        const sent = transfer("Citibank Na");
        const views = buildSortViews(
            input({ cards: [citi], items: [sent, received] }),
        );
        expect(views).toHaveLength(1);
        expect(views[0].duplicate).toMatchObject({
            kind: "captured",
            view: { item: { id: "b" } },
        });
        // The spend goes with "Discard new", even when it came last
        const late = { ...sent, captured_at: "2026-11-20T04:09:00Z" };
        expect(
            buildSortViews(input({ cards: [citi], items: [late, received] }))[0]
                .item.id,
        ).toBe("a");
        for (const other of [
            { ...sent, source: "wallet" },
            { ...sent, amount: 501 },
            { ...sent, captured_at: "2026-11-20T03:00:00Z" },
        ])
            expect(
                buildSortViews(
                    input({ cards: [citi], items: [other, received] }),
                ),
            ).toHaveLength(2);
    });

    it("lists the question between duplicates and what needs something", () => {
        const views = buildSortViews(
            input({
                cards: [citi],
                items: [item({ id: "needs" }), transfer("Citibank Na")],
            }),
        );
        expect(groupSortViews(views).map((g) => g.id)).toEqual([
            "kind",
            "needs",
        ]);
    });
});
