import { describe, expect, it } from "vitest";
import type { RecurringItem } from "../../types/finance";
import { formatISODate } from "../dateUtils";
import { checkRecurringBillsReminders } from "../reminders/rules";
import {
    dueInMonth,
    isDueDatePaid,
    nextUnpaidDueDate,
    showsLatestPrice,
    upcomingBills,
} from "../recurringPaid";

function item(over: Partial<RecurringItem> = {}): RecurringItem {
    return {
        id: "netflix",
        household_id: "hh",
        owner_id: "mem-alex",
        type: "subscription",
        name: "Netflix",
        amount: 20,
        frequency: "monthly",
        due_day: 3,
        monthly_amortized_amount: 20,
        ...over,
    };
}
const pay = (dueOn: string, amount = 20, date = dueOn) => ({
    expense_id: `e-${dueOn}-${date}`,
    due_on: dueOn,
    date,
    amount,
});
const yearly = (over: Partial<RecurringItem> = {}) =>
    item({
        id: "cloud",
        name: "Cloud",
        frequency: "annually",
        payment_month: 8,
        due_day: 15,
        amount: 120,
        ...over,
    });
const JAN_2 = new Date(2027, 0, 2);
const next = (i: RecurringItem, from = JAN_2) => {
    const date = nextUnpaidDueDate(i, from);
    return date && formatISODate(date);
};

describe("nextUnpaidDueDate", () => {
    it("moves past due dates paid early", () => {
        expect(next(item())).toBe("2027-01-03");
        expect(next(item({ payments: [pay("2027-01-03")] }))).toBe(
            "2027-02-03",
        );
        expect(
            next(item({ payments: [pay("2027-01-03"), pay("2027-02-03")] })),
        ).toBe("2027-03-03");
    });

    it("covers a yearly item for its whole year", () => {
        const paid = yearly({ payments: [pay("2026-08-15", 120)] });
        expect(next(paid, new Date(2026, 7, 10))).toBe("2027-08-15");
        expect(isDueDatePaid(paid, "2027-08-15")).toBe(false);
    });

    it("survives a changed due day", () => {
        const moved = item({ due_day: 10, payments: [pay("2027-01-03")] });
        expect(next(moved)).toBe("2027-02-10");
    });
});

describe("showsLatestPrice", () => {
    it("is false for a second charge, or one older than the last paid", () => {
        const paid = item({ payments: [pay("2027-01-03")] });
        expect(showsLatestPrice(item(), "2027-01-03")).toBe(true);
        expect(showsLatestPrice(paid, "2027-02-03")).toBe(true);
        expect(showsLatestPrice(paid, "2027-01-03")).toBe(false);
        expect(showsLatestPrice(paid, "2026-12-03")).toBe(false);
    });
});

describe("dueInMonth", () => {
    const due = (items: RecurringItem[], month = "2027-01") =>
        dueInMonth(items, month).map((d) => [d.item.id, d.dueOn, d.paid]);

    it("lists monthly items, and yearly ones only in their month", () => {
        const items = [
            yearly(),
            item({ id: "b", name: "Broadband", due_day: 14 }),
            item({ payments: [pay("2027-01-03", 22, "2027-01-02")] }),
        ];
        expect(due(items)).toEqual([
            ["netflix", "2027-01-03", 22],
            ["b", "2027-01-14", null],
        ]);
        expect(due(items, "2027-08").map(([id]) => id)).toContain("cloud");
    });

    it("adds up two charges for one due date", () => {
        const twice = item({
            payments: [
                pay("2027-01-03", 20),
                pay("2027-01-03", 5.5, "2027-01-09"),
            ],
        });
        expect(due([twice])).toEqual([["netflix", "2027-01-03", 25.5]]);
    });

    it("leaves out CPF OA items and due dates outside an item's life", () => {
        expect(due([item({ paid_from_cpf_oa: true })])).toEqual([]);
        expect(due([item({ start_date: "2027-01-20" })])).toEqual([]);
        expect(due([item({ end_date: "2027-01-02" })])).toEqual([]);
        expect(due([item({ end_date: "2026-12-31" })])).toEqual([]);
    });
});

describe("upcomingBills", () => {
    const ids = (items: RecurringItem[], today = JAN_2) =>
        upcomingBills(items, today).bills.map((b) => b.item.id);
    const broadband = item({ id: "b", name: "Broadband", due_day: 14 });

    it("moves a paid item to its next due date", () => {
        const paid = item({ payments: [pay("2027-01-03")] });
        expect(ids([item(), broadband])).toEqual(["netflix", "b"]);
        expect(ids([paid, broadband])).toEqual(["b", "netflix"]);
        expect(upcomingBills([paid, broadband], JAN_2).allPaid).toBe(false);
    });

    it("is all paid until the next one is a week away", () => {
        const paid = item({ payments: [pay("2027-01-03")] });
        expect(upcomingBills([paid, yearly()], JAN_2).allPaid).toBe(true);
        expect(upcomingBills([paid], new Date(2027, 0, 28)).allPaid).toBe(
            false,
        );
    });

    it("is never all paid without anything due this month", () => {
        expect(upcomingBills([yearly()], JAN_2).allPaid).toBe(false);
        expect(upcomingBills([], JAN_2).allPaid).toBe(false);
    });

    it("drops an item paid to its end", () => {
        const last = item({
            end_date: "2027-01-31",
            payments: [pay("2027-01-03")],
        });
        expect(ids([last])).toEqual([]);
    });
});

describe("due reminders", () => {
    it("skip a due date that is paid", () => {
        const remind = (i: RecurringItem) =>
            checkRecurringBillsReminders([i], JAN_2).map(
                (r) => r.data?.dueDate,
            );
        expect(remind(item())).toEqual(["2027-01-03"]);
        expect(remind(item({ payments: [pay("2027-01-03")] }))).toEqual([]);
        // Yearly, reminded within 30 days
        const soon = yearly({ payment_month: 1 });
        expect(remind(soon)).toEqual(["2027-01-15"]);
        expect(remind({ ...soon, payments: [pay("2027-01-15", 120)] })).toEqual(
            [],
        );
    });
});
