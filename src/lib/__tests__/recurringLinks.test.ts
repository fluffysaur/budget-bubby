import { describe, expect, it } from "vitest";
import type {
    Category,
    Expense,
    HouseholdMember,
    MonthlyBudgetHistoryRow,
    RecurringItem,
} from "../../types/finance";
import {
    calculateExpenseTrends,
    calculateHouseholdSettlement,
    calculateSpendableMonth,
    calculateSpendablePacing,
} from "../financialFormulas";
import { calculateRecurringCategorySpend } from "../recurringItems";
import {
    applyPayment,
    attachPayments,
    dropPayment,
    endItemOn,
    nearestDueDate,
    payableItems,
    withoutPlannedPayments,
} from "../recurringLinks";
import { computeBaseline } from "../roadmap/baseline";
import { scopeRoadmapToMember } from "../roadmap/memberScope";

const ALEX = "mem-alex";
const SAM = "mem-sam";
const FUN: Category = {
    id: "cat-fun",
    household_id: "hh",
    name: "Lifestyle",
    color: "#000000",
    icon: "sparkles",
    group: "spendable",
} as Category;

function item(over: Partial<RecurringItem> = {}): RecurringItem {
    const base: RecurringItem = {
        id: "sub",
        household_id: "hh",
        owner_id: ALEX,
        type: "subscription",
        name: "Netflix",
        amount: 20,
        frequency: "monthly",
        due_day: 5,
        category_id: FUN.id,
        monthly_amortized_amount: 20,
        ...over,
    };
    return base;
}

function spend(over: Partial<Expense> = {}): Expense {
    return {
        id: "e1",
        household_id: "hh",
        payer_id: ALEX,
        category_id: FUN.id,
        date: "2027-01-05",
        item: "Netflix",
        amount: 22,
        is_shared: false,
        split_ratio: 0,
        settled: false,
        recurring_item_id: "sub",
        recurring_due_on: "2027-01-05",
        ...over,
    };
}

const row = (month: string, ownerId = ALEX): MonthlyBudgetHistoryRow =>
    ({
        budget: { id: `b-${month}-${ownerId}`, month, owner_id: ownerId },
        categories: [
            { category_id: FUN.id, allocated_amount: 100, percentage: 1 },
        ],
    }) as unknown as MonthlyBudgetHistoryRow;

/** Spent in `month` by the spendable-month and trends engines, which must agree. */
function spentIn(
    month: string,
    items: RecurringItem[],
    expenses: Expense[],
    memberId?: string,
): number {
    const recurringItems = attachPayments(items, expenses);
    const perspective = memberId ?? "household";
    const spendable = calculateSpendableMonth(month, {
        history: [row(month, ALEX), row(month, SAM)],
        expenses,
        categories: [FUN],
        recurringItems,
        memberId,
        perspective,
    }).spent;
    const trends = calculateExpenseTrends(
        expenses,
        [FUN],
        recurringItems,
        perspective,
        memberId,
        month,
        1,
    ).currentMonthTotal;
    expect(trends).toBe(spendable);
    return spendable;
}

describe("nearestDueDate", () => {
    it("pays the nearest due date, even in another month", () => {
        const due1st = item({ due_day: 1 });
        expect(nearestDueDate(due1st, "2027-01-31")).toBe("2027-02-01");
        expect(nearestDueDate(due1st, "2027-01-03")).toBe("2027-01-01");
        expect(nearestDueDate(item({ due_day: 30 }), "2027-01-02")).toBe(
            "2026-12-30",
        );
    });

    it("clamps to short months and takes the earlier date on a tie", () => {
        expect(nearestDueDate(item({ due_day: 31 }), "2027-02-27")).toBe(
            "2027-02-28",
        );
        // 15 days from both 1 Apr and 1 May
        expect(nearestDueDate(item({ due_day: 1 }), "2027-04-16")).toBe(
            "2027-04-01",
        );
    });

    it("keeps to months the item is active in", () => {
        const fromFeb = item({ due_day: 28, start_date: "2027-02-01" });
        expect(nearestDueDate(fromFeb, "2027-02-02")).toBe("2027-02-28");
    });

    it("finds a yearly due date across the new year", () => {
        const yearly = item({
            frequency: "annually",
            payment_month: 1,
            due_day: 2,
        });
        expect(nearestDueDate(yearly, "2026-12-29")).toBe("2027-01-02");
        expect(
            nearestDueDate({ ...yearly, payment_month: null }, "2026-12-29"),
        ).toBeNull();
    });
});

describe("counting a linked spend", () => {
    it("replaces the planned amount of a monthly item", () => {
        expect(spentIn("2027-01", [item()], [])).toBe(20);
        expect(spentIn("2027-01", [item()], [spend()])).toBe(22);
        // Not linked: both count, as before
        expect(
            spentIn("2027-01", [item()], [spend({ recurring_item_id: null })]),
        ).toBe(42);
    });

    it("keeps the planned amount in months without a payment", () => {
        expect(spentIn("2026-12", [item()], [spend()])).toBe(20);
        expect(spentIn("2027-02", [item()], [spend()])).toBe(20);
    });

    it("counts two charges for the same due date", () => {
        expect(
            spentIn("2027-01", [item()], [spend(), spend({ id: "e2" })]),
        ).toBe(44);
    });

    it("counts the money in the month spent, and pays the due date's month", () => {
        const due1st = item({ due_day: 1 });
        const early = spend({
            date: "2027-01-31",
            recurring_due_on: "2027-02-01",
        });
        // January: its own planned S$20 plus the S$22 charge
        expect(spentIn("2027-01", [due1st], [early])).toBe(42);
        expect(spentIn("2027-02", [due1st], [early])).toBe(0);
    });

    it.each([
        ["yearly subscription", { frequency: "annually", payment_month: 1 }],
        ["monthly insurance", { type: "insurance", category_id: null }],
        ["monthly tax", { type: "tax", category_id: null }],
        [
            "yearly insurance",
            { type: "insurance", frequency: "annually", payment_month: 1 },
        ],
    ] as [string, Partial<RecurringItem>][])(
        "adds nothing for a %s",
        (_name, over) => {
            const items = [item(over)];
            const paid = [spend({ amount: 1200 })];
            expect(spentIn("2027-01", items, paid)).toBe(
                spentIn("2027-01", items, []),
            );
            expect(withoutPlannedPayments(paid, items)).toEqual([]);
        },
    );

    it("drops a joint item's planned amount for both members", () => {
        const joint = [item({ owner_id: "joint" })];
        const paid = [spend({ is_shared: true, split_ratio: 0.25 })];
        expect(spentIn("2027-01", joint, [], ALEX)).toBe(10);
        expect(spentIn("2027-01", joint, paid, ALEX)).toBe(16.5);
        expect(spentIn("2027-01", joint, paid, SAM)).toBe(5.5);
        expect(spentIn("2027-01", joint, paid)).toBe(22);
    });

    it("leaves settling up unchanged", () => {
        const members = [
            { id: ALEX, display_name: "Alex" },
            { id: SAM, display_name: "Sam" },
        ] as unknown as HouseholdMember[];
        const shared = { is_shared: true, split_ratio: 0.5 };
        expect(calculateHouseholdSettlement([spend(shared)], members)).toEqual(
            calculateHouseholdSettlement(
                [spend({ ...shared, recurring_item_id: null })],
                members,
            ),
        );
    });

    it("counts a spend normally once its item is gone", () => {
        expect(spentIn("2027-01", [], [spend()])).toBe(22);
    });

    it("leaves planned payments out of pacing", () => {
        const pacing = calculateSpendablePacing({
            month: "2027-01",
            todayDate: "2027-01-10",
            expenses: [
                spend({ amount: 1200 }),
                spend({ id: "e2", amount: 5, recurring_item_id: null }),
            ],
            categories: [FUN],
            recurringItems: [item({ type: "insurance" })],
            monthlyCap: 100,
        });
        expect(pacing.spendableSpent).toBe(5);
    });

    it("counts once in the Roadmap baseline, household and personal", () => {
        const months = ["2026-10", "2026-11", "2026-12"];
        const expenses = months.map((m) =>
            spend({ id: m, date: `${m}-05`, recurring_due_on: `${m}-05` }),
        );
        const yearly = item({
            id: "joint-tax",
            owner_id: "joint",
            type: "tax",
            frequency: "annually",
            payment_month: 12,
        });
        expenses.push(
            spend({
                id: "tax",
                date: "2026-12-05",
                amount: 900,
                recurring_item_id: "joint-tax",
                recurring_due_on: "2026-12-05",
            }),
        );
        const recurringItems = attachPayments([item(), yearly], expenses);
        const rows = months.map((m) => row(m));
        const all = { rows, expenses, recurringItems };
        const input = { today: "2027-01-02", categories: [FUN] };
        expect(computeBaseline({ ...input, ...all }).averageMonthlySpend).toBe(
            22,
        );
        const mine = scopeRoadmapToMember(
            {
                ...all,
                accounts: [],
                snapshots: [],
                statements: [],
                goals: [],
                bonusEvents: [],
            },
            ALEX,
            [ALEX, SAM],
        );
        expect(
            computeBaseline({
                ...input,
                rows: mine.rows,
                expenses: mine.expenses,
                recurringItems: mine.recurringItems,
            }).averageMonthlySpend,
        ).toBe(22);
    });
});

describe("payments on items", () => {
    it("adds, moves and removes a payment", () => {
        const items = attachPayments([item(), item({ id: "gym" })], [spend()]);
        expect(items[0].payments).toHaveLength(1);

        const moved = applyPayment(items, spend({ recurring_item_id: "gym" }));
        expect(moved[0].payments).toEqual([]);
        expect(moved[1].payments?.[0].expense_id).toBe("e1");

        const unlinked = applyPayment(
            items,
            spend({ recurring_item_id: null }),
        );
        expect(unlinked[0].payments).toEqual([]);
        expect(dropPayment(items, "e1")[0].payments).toEqual([]);
        expect(calculateRecurringCategorySpend(unlinked, "2027-01").total).toBe(
            40,
        );
    });

    it("ignores goal spending", () => {
        expect(
            attachPayments([item()], [spend({ goal_id: "g1" })])[0].payments,
        ).toEqual([]);
    });
});

describe("payableItems", () => {
    it("lists active items, closest due date first, without CPF OA ones", () => {
        const list = payableItems(
            [
                item({
                    id: "longAgo",
                    frequency: "annually",
                    payment_month: 9,
                }),
                item({ id: "late", due_day: 20 }),
                item({ id: "soon", due_day: 3 }),
                item({ id: "oa", paid_from_cpf_oa: true }),
                item({ id: "ended", end_date: "2026-11-30" }),
                item({ id: "future", start_date: "2027-03-01" }),
            ],
            "2027-01-05",
        );
        expect(list.map((p) => p.item.id)).toEqual(["soon", "late", "longAgo"]);
    });

    it("keeps the linked item after it ended", () => {
        const ended = item({ id: "ended", end_date: "2026-11-30" });
        expect(payableItems([ended], "2027-01-05", "ended")).toHaveLength(1);
    });
});

describe("endItemOn", () => {
    it("ends last month while this month's payment is still to come", () => {
        expect(endItemOn(item({ due_day: 20 }), "2027-01-10")).toBe(
            "2026-12-31",
        );
    });

    it("ends today once this month is due or paid", () => {
        expect(endItemOn(item({ due_day: 5 }), "2027-01-10")).toBe(
            "2027-01-10",
        );
        const [paid] = attachPayments(
            [item({ due_day: 12 })],
            [spend({ recurring_due_on: "2027-01-12" })],
        );
        expect(endItemOn(paid, "2027-01-10")).toBe("2027-01-10");
        expect(
            endItemOn(
                item({ due_day: 20, start_date: "2027-01-01" }),
                "2027-01-10",
            ),
        ).toBe("2027-01-10");
    });
});
