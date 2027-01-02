import { describe, it, expect } from "vitest";
import {
    getStatementDate,
    getLatestClosedMonth,
    getUnpaidCardCycles,
    lastStatementMonth,
    sumUnpaidCardBills,
} from "../src/lib/creditCardCycles";
import {
    checkMissingCreditCardStatements,
    checkPendingCreditCardDueReminders,
} from "../src/lib/reminders/rules";
import type { CreditCard, CreditCardStatement } from "../src/types/finance";

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
    id: "c1",
    household_id: "h1",
    owner_id: "m1",
    name: "Daily Card",
    bank: "Bank",
    billing_day: 10,
    due_day: 28,
    color: "#dfc2ff",
    is_active: true,
    ...over,
});

const stmt = (
    over: Partial<CreditCardStatement> = {},
): CreditCardStatement => ({
    id: "s1",
    card_id: "c1",
    household_id: "h1",
    month: "2026-10",
    statement_amount: 120,
    due_date: "2026-10-28",
    is_paid: false,
    ...over,
});

describe("getStatementDate", () => {
    it("uses the billing day of the month", () => {
        expect(getStatementDate("2026-10", 10)).toBe("2026-10-10");
    });

    it("clamps to short months", () => {
        expect(getStatementDate("2026-02", 31)).toBe("2026-02-28");
    });
});

describe("getLatestClosedMonth", () => {
    it("is the current month once the billing day is reached", () => {
        expect(getLatestClosedMonth(card(), "2026-11-10")).toBe("2026-11");
    });

    it("is the previous month before the billing day", () => {
        expect(getLatestClosedMonth(card(), "2026-11-09")).toBe("2026-10");
    });

    it("rolls back across years", () => {
        expect(getLatestClosedMonth(card(), "2026-01-03")).toBe("2025-12");
    });
});

describe("getUnpaidCardCycles", () => {
    it("computes a pending cycle with no logged statement", () => {
        const cycles = getUnpaidCardCycles([card()], [], "2026-11-12");
        expect(cycles).toHaveLength(1);
        expect(cycles[0]).toMatchObject({
            month: "2026-11",
            statementDate: "2026-11-10",
            dueDate: "2026-11-28",
            status: "pending",
            amount: null,
            statement: null,
            daysUntilDue: 16,
        });
    });

    it("rolls the due date to next month when due day is not after billing day", () => {
        const cycles = getUnpaidCardCycles(
            [card({ billing_day: 25, due_day: 10 })],
            [],
            "2026-11-26",
        );
        expect(cycles[0].dueDate).toBe("2026-12-10");
    });

    it("prefers the logged statement's amount and due date", () => {
        const logged = stmt({
            month: "2026-11",
            statement_amount: 250.5,
            due_date: "2026-11-30",
        });
        const cycles = getUnpaidCardCycles([card()], [logged], "2026-11-12");
        expect(cycles[0]).toMatchObject({
            status: "unpaid",
            amount: 250.5,
            dueDate: "2026-11-30",
            statement: logged,
        });
    });

    it("hides a paid latest cycle", () => {
        const paid = stmt({ month: "2026-11", is_paid: true });
        expect(getUnpaidCardCycles([card()], [paid], "2026-11-12")).toEqual([]);
    });

    it("keeps older logged unpaid statements and flags them overdue", () => {
        const old = stmt({
            id: "old",
            month: "2026-09",
            due_date: "2026-09-28",
        });
        const cycles = getUnpaidCardCycles([card()], [old], "2026-11-12");
        expect(cycles.map((c) => c.month)).toEqual(["2026-09", "2026-11"]);
        expect(cycles[0].daysUntilDue).toBeLessThan(0);
    });

    it("expects no new statement from a closed card", () => {
        expect(
            getUnpaidCardCycles([card({ is_active: false })], [], "2026-11-12"),
        ).toEqual([]);
    });

    it("keeps a closed card's logged bills until they are paid", () => {
        const closed = card({ is_active: false, closed_at: "2026-11-12" });
        const older = stmt({ id: "older", month: "2026-09" });
        const latest = stmt({ id: "latest", month: "2026-11" });
        const on = (...list: CreditCardStatement[]) =>
            getUnpaidCardCycles([closed], list, "2026-11-12").map(
                (c) => c.month,
            );
        expect(on(older, latest)).toEqual(["2026-09", "2026-11"]);
        // Never an unlogged cycle in its place
        expect(on(older)).toEqual(["2026-09"]);
        expect(on({ ...older, is_paid: true })).toEqual([]);
    });

    it("sorts by due date across cards", () => {
        const a = card({ id: "a", due_day: 28 });
        const b = card({ id: "b", due_day: 20 });
        const cycles = getUnpaidCardCycles([a, b], [], "2026-11-12");
        expect(cycles.map((c) => c.card.id)).toEqual(["b", "a"]);
    });

    it("filters by owner when a member id is given", () => {
        const mine = card({ id: "a", owner_id: "m1" });
        const theirs = card({ id: "b", owner_id: "m2" });
        const cycles = getUnpaidCardCycles(
            [mine, theirs],
            [],
            "2026-11-12",
            "m1",
        );
        expect(cycles.map((c) => c.card.id)).toEqual(["a"]);
    });
});

describe("checkPendingCreditCardDueReminders", () => {
    // billing 10, due 28 -> November cycle due 2026-11-28
    it("stays quiet outside every offset", () => {
        expect(
            checkPendingCreditCardDueReminders([card()], [], "2026-11-12"),
        ).toEqual([]);
    });

    it.each([
        ["2026-11-23", "Daily Card Due in 5 Days", "d5"],
        ["2026-11-27", "Daily Card Due Tomorrow", "d1"],
        ["2026-11-28", "Daily Card Due Today", "d0"],
        ["2026-11-29", "Daily Card Overdue", "overdue"],
    ])("fires on %s without a logged statement", (day, title, stage) => {
        const [r] = checkPendingCreditCardDueReminders(
            [card()],
            [],
            day,
            [5, 1, 0],
        );
        expect(r).toMatchObject({
            id: `reminder-cc-due-c1-2026-11-${stage}`,
            type: "credit_card_due",
            title,
            message: "Statement pending",
        });
    });

    it("skips cycles that already have a logged statement", () => {
        const logged = stmt({ month: "2026-11", due_date: "2026-11-28" });
        expect(
            checkPendingCreditCardDueReminders(
                [card()],
                [logged],
                "2026-11-27",
                [5, 1, 0],
            ),
        ).toEqual([]);
    });
});

describe("closed card statements", () => {
    // Billing day 10
    const closed = card({ is_active: false, closed_at: "2026-11-12" });

    it("never asks for a statement", () => {
        const list = [closed, card({ id: "c2", is_active: false })];
        expect(
            checkPendingCreditCardDueReminders(list, [], "2026-11-29"),
        ).toEqual([]);
        expect(checkMissingCreditCardStatements(list, [], "2026-12-15")).toEqual(
            [],
        );
    });

    it("allows one last statement, after any missed before closing", () => {
        const nov = stmt({ month: "2026-11" });
        const dec = stmt({ month: "2026-12" });
        expect(lastStatementMonth(closed, [])).toBe("2026-11");
        expect(lastStatementMonth(closed, [nov])).toBe("2026-12");
        expect(lastStatementMonth(closed, [nov, dec])).toBeNull();
        expect(lastStatementMonth(closed, [dec])).toBeNull();
    });

    it("ends with that day's statement when closed on the billing day", () => {
        const onBillingDay = { ...closed, closed_at: "2026-11-10" };
        expect(lastStatementMonth(onBillingDay, [])).toBe("2026-11");
        expect(
            lastStatementMonth(onBillingDay, [stmt({ month: "2026-11" })]),
        ).toBeNull();
    });

    it("has none for an open card", () => {
        expect(lastStatementMonth(card(), [])).toBeNull();
    });
});

describe("sumUnpaidCardBills", () => {
    const mine = card({ id: "c1", owner_id: "m1", billing_day: 10, due_day: 28 });
    const partner = card({ id: "c2", owner_id: "m2", billing_day: 15, due_day: 5 });
    const joint = card({ id: "c3", owner_id: "", billing_day: 20, due_day: 10 });
    const inactive = card({
        id: "c4",
        owner_id: "m1",
        is_active: false,
        billing_day: 10,
        due_day: 28,
    });

    it("counts older unpaid statement when latest closed month is unlogged", () => {
        const older = stmt({
            id: "s-old",
            card_id: "c1",
            month: "2026-09",
            statement_amount: 425.5,
            due_date: "2026-09-28",
            is_paid: false,
        });

        expect(sumUnpaidCardBills([mine], [older], "2026-11-12")).toBe(425.5);
    });

    it("counts both older unpaid and latest unpaid statements on the same card", () => {
        const older = stmt({
            id: "s-old",
            card_id: "c1",
            month: "2026-09",
            statement_amount: 300.25,
            due_date: "2026-09-28",
            is_paid: false,
        });
        const latest = stmt({
            id: "s-latest",
            card_id: "c1",
            month: "2026-11",
            statement_amount: 510.75,
            due_date: "2026-11-28",
            is_paid: false,
        });

        expect(sumUnpaidCardBills([mine], [older, latest], "2026-11-12")).toBe(
            811,
        );
    });

    it("keeps older unpaid counted when latest statement is already paid", () => {
        const older = stmt({
            id: "s-old",
            card_id: "c1",
            month: "2026-09",
            statement_amount: 200,
            due_date: "2026-09-28",
            is_paid: false,
        });
        const latestPaid = stmt({
            id: "s-latest",
            card_id: "c1",
            month: "2026-11",
            statement_amount: 500,
            due_date: "2026-11-28",
            is_paid: true,
        });

        expect(
            sumUnpaidCardBills([mine], [older, latestPaid], "2026-11-12"),
        ).toBe(200);
    });

    it("returns 0 unpaid when all statements are paid", () => {
        const olderPaid = stmt({
            id: "s-old",
            card_id: "c1",
            month: "2026-09",
            statement_amount: 200,
            due_date: "2026-09-28",
            is_paid: true,
        });
        const latestPaid = stmt({
            id: "s-latest",
            card_id: "c1",
            month: "2026-11",
            statement_amount: 500,
            due_date: "2026-11-28",
            is_paid: true,
        });

        expect(
            sumUnpaidCardBills([mine], [olderPaid, latestPaid], "2026-11-12"),
        ).toBe(0);
    });

    it("agrees with getUnpaidCardCycles in Combined and personal views and counts a closed card's bill", () => {
        const allCards = [mine, partner, joint, inactive];
        const allStmts = [
            stmt({
                id: "s-m1-old",
                card_id: "c1",
                month: "2026-09",
                statement_amount: 120,
                due_date: "2026-09-28",
            }),
            stmt({
                id: "s-m2-old",
                card_id: "c2",
                month: "2026-09",
                statement_amount: 250,
                due_date: "2026-10-05",
            }),
            stmt({
                id: "s-joint-old",
                card_id: "c3",
                month: "2026-08",
                statement_amount: 80,
                due_date: "2026-09-10",
            }),
            stmt({
                id: "s-inactive",
                card_id: "c4",
                month: "2026-09",
                statement_amount: 999,
                due_date: "2026-09-28",
            }),
        ];

        // Combined: mine (120) + partner (250) + joint (80) + closed (999) = 1449
        const combinedHome = getUnpaidCardCycles(
            allCards,
            allStmts,
            "2026-11-12",
        ).reduce((acc, c) => acc + (c.amount ?? 0), 0);
        expect(sumUnpaidCardBills(allCards, allStmts, "2026-11-12")).toBe(1449);
        expect(combinedHome).toBe(1449);

        // Personal m1: mine (120) + joint (80) + closed (999) = 1199
        const m1Home = getUnpaidCardCycles(
            allCards,
            allStmts,
            "2026-11-12",
            "m1",
        ).reduce((acc, c) => acc + (c.amount ?? 0), 0);
        expect(sumUnpaidCardBills(allCards, allStmts, "2026-11-12", "m1")).toBe(
            1199,
        );
        expect(m1Home).toBe(1199);
    });
});
