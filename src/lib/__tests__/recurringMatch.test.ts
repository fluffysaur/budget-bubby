import { describe, expect, it } from "vitest";
import type {
    InboxItem,
    MerchantRule,
    RecurringItem,
} from "../../types/finance";
import {
    changedPrice,
    isSameShop,
    rememberedItemId,
    suggestRecurringItem,
} from "../recurringMatch";

const ALEX = "mem-alex";
const SAM = "mem-sam";

function item(over: Partial<RecurringItem> = {}): RecurringItem {
    return {
        id: "netflix",
        household_id: "hh",
        owner_id: ALEX,
        type: "subscription",
        name: "Netflix Premium",
        amount: 20,
        frequency: "monthly",
        due_day: 3,
        monthly_amortized_amount: 20,
        ...over,
    };
}

const suggest = (
    items: RecurringItem[],
    over: Partial<Parameters<typeof suggestRecurringItem>[0]> = {},
) => {
    const { match, options } = suggestRecurringItem({
        merchantKey: "netflix com",
        amount: 20,
        date: "2027-01-03",
        memberId: ALEX,
        rememberedId: null,
        items,
        ...over,
    });
    return {
        match: match?.item.id ?? null,
        options: options.map((o) => o.item.id),
    };
};
const NONE = { match: null, options: [] };
const only = (match: string) => ({ match, options: [] });

describe("isSameShop", () => {
    it.each([
        ["netflix com", "Netflix Premium", true],
        ["spotify p12ab34", "Spotify (Family)", true],
        ["hbo max", "HBO Max", true],
        ["apple com bill", "Apple Music Family", true],
        ["ntuc fairprice", "Netflix Premium", false],
        // Nothing but words any shop could use
        ["home fix", "Home Insurance", false],
        ["income insurance", "Income Enhanced Shield", true],
        ["mobile shop", "Simba Mobile", false],
    ])("%s and %s: %s", (shop, name, same) => {
        expect(isSameShop(shop, { name, type: "other" })).toBe(same);
    });

    it("doesn't take the insurer Income for income tax", () => {
        const tax = { name: "Income Tax (2026)", type: "tax" as const };
        expect(isSameShop("income insurance", tax)).toBe(false);
        expect(isSameShop("iras income tax", tax)).toBe(false);
    });
});

describe("suggestRecurringItem", () => {
    it("picks the item with the shop's name, even at a new price", () => {
        expect(suggest([item()])).toEqual(only("netflix"));
        expect(suggest([item()], { amount: 22 })).toEqual(only("netflix"));
    });

    it("says which due date is paid, across a month end", () => {
        const { match } = suggestRecurringItem({
            merchantKey: "netflix",
            amount: 20,
            date: "2027-01-31",
            memberId: ALEX,
            rememberedId: null,
            items: [item({ due_day: 1 })],
        });
        expect(match?.dueOn).toBe("2027-02-01");
    });

    it("suggests nothing for another shop, unless it is remembered", () => {
        expect(suggest([item()], { merchantKey: "dlocal" })).toEqual(NONE);
        expect(
            suggest([item()], {
                merchantKey: "dlocal",
                rememberedId: "netflix",
            }),
        ).toEqual(only("netflix"));
    });

    it("skips a due date that is already paid", () => {
        const paid = item({
            payments: [
                {
                    expense_id: "e1",
                    due_on: "2027-01-03",
                    date: "2027-01-02",
                    amount: 20,
                },
            ],
        });
        expect(suggest([paid])).toEqual(NONE);
        expect(suggest([paid], { date: "2027-02-03" })).toEqual(
            only("netflix"),
        );
    });

    it("skips ended items, CPF OA ones and the partner's own", () => {
        expect(suggest([item({ end_date: "2026-11-30" })])).toEqual(NONE);
        expect(suggest([item({ paid_from_cpf_oa: true })])).toEqual(NONE);
        expect(suggest([item({ owner_id: SAM })])).toEqual(NONE);
        expect(suggest([item({ owner_id: "joint" })])).toEqual(only("netflix"));
    });

    it("leaves shopping alone where a small subscription also bills", () => {
        const prime = item({ id: "prime", name: "Amazon Prime", amount: 4.99 });
        const at = (amount: number) =>
            suggest([prime], { merchantKey: "amazon", amount });
        expect(at(85)).toEqual(NONE);
        expect(at(5.99)).toEqual(only("prime"));
    });

    it("takes any amount for a bill, or an item without one", () => {
        const bill = item({ id: "sp", type: "bill", name: "SP Group" });
        expect(
            suggest([bill], { merchantKey: "sp group", amount: 185 }),
        ).toEqual(only("sp"));
        expect(suggest([item({ amount: 0 })], { amount: 12 })).toEqual(
            only("netflix"),
        );
    });

    describe("one shop, several items", () => {
        const icloud = item({
            id: "icloud",
            name: "Apple iCloud",
            amount: 3.98,
            due_day: 5,
        });
        const music = item({
            id: "music",
            name: "Apple Music",
            amount: 6.98,
            due_day: 9,
        });
        const at = (amount: number, over = {}) =>
            suggest([icloud, music], {
                merchantKey: "apple com bill",
                amount,
                ...over,
            });

        it("lets the amount decide", () => {
            expect(at(3.98)).toEqual(only("icloud"));
            expect(at(6.98)).toEqual(only("music"));
        });

        it("offers both when the amount fits neither", () => {
            expect(at(5.2)).toEqual({
                match: null,
                options: ["icloud", "music"],
            });
            // Even if one is remembered: it may be the other's new price
            expect(at(5.2, { rememberedId: "music" }).match).toBeNull();
        });

        it("lets the due date decide between equal amounts", () => {
            const twin = item({ ...music, amount: 3.98 });
            expect(
                suggest([icloud, twin], {
                    merchantKey: "apple",
                    amount: 3.98,
                    date: "2027-01-09",
                }),
            ).toEqual(only("music"));
        });

        it("asks when even the due date is the same", () => {
            const twin = item({ ...music, amount: 3.98, due_day: 5 });
            const both = [icloud, twin];
            const over = { merchantKey: "apple", amount: 3.98 };
            expect(suggest(both, over)).toEqual({
                match: null,
                options: ["icloud", "music"],
            });
            expect(suggest(both, { ...over, rememberedId: "music" })).toEqual(
                only("music"),
            );
        });
    });
});

describe("rememberedItemId", () => {
    const capture = (id: string, at: string, expenseId: string) =>
        ({
            id,
            merchant_key: "great northern",
            captured_at: at,
            expense_id: expenseId,
        }) as InboxItem;
    const paid = item({
        id: "life",
        payments: [
            {
                expense_id: "e1",
                due_on: "2026-12-03",
                date: "2026-12-03",
                amount: 20,
            },
        ],
    });

    it("reads it from the shop's rule", () => {
        const rule = {
            merchant_key: "netflix com",
            recurring_item_id: "netflix",
        } as MerchantRule;
        expect(rememberedItemId("netflix com", [rule], [], [])).toBe("netflix");
        expect(rememberedItemId("grab", [rule], [], [])).toBeNull();
    });

    it("falls back to what the last capture paid for", () => {
        const first = capture("a", "2026-12-03T01:00:00Z", "e1");
        const later = capture("b", "2026-12-20T01:00:00Z", "e2");
        expect(rememberedItemId("great northern", [], [first], [paid])).toBe(
            "life",
        );
        // Unlinked since, so it is forgotten
        expect(
            rememberedItemId("great northern", [], [first, later], [paid]),
        ).toBeNull();
    });
});

describe("changedPrice", () => {
    it("notices any change in S$", () => {
        expect(changedPrice(item(), { amount: 22 }, false)).toBe(22);
        expect(changedPrice(item(), { amount: 20.01 }, false)).toBe(20.01);
        expect(changedPrice(item(), { amount: 20 }, false)).toBeNull();
    });

    it("ignores small exchange-rate shifts", () => {
        const usd = (amount: number) => ({ amount, original_currency: "USD" });
        expect(changedPrice(item(), usd(20.9), false)).toBeNull();
        expect(changedPrice(item(), usd(22), false)).toBe(22);
    });

    it("never asks for bills or split charges", () => {
        expect(
            changedPrice(item({ type: "bill" }), { amount: 90 }, false),
        ).toBeNull();
        expect(changedPrice(item(), { amount: 10 }, true)).toBeNull();
    });
});
