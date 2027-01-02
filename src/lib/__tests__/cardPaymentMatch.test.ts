import { describe, it, expect } from "vitest";
import { findCardPaymentHint } from "../capture/cardPaymentHint";
import {
    matchPaymentCard,
    paidStatementFields,
    planStatementPayment,
} from "../capture/cardPaymentMatch";
import type { CreditCard, CreditCardStatement } from "../../types/finance";

// Made-up cards, digits and amounts.
function card(over: Partial<CreditCard>): CreditCard {
    return {
        id: "c1",
        household_id: "hh",
        owner_id: "m1",
        name: "Card",
        bank: "Citibank",
        last4: null,
        billing_day: 25,
        due_day: 18,
        color: "#000",
        is_active: true,
        ...over,
    };
}

function statement(over: Partial<CreditCardStatement>): CreditCardStatement {
    return {
        id: "s1",
        card_id: "c1",
        household_id: "hh",
        month: "2026-11",
        statement_amount: 1500,
        due_date: "2026-12-18",
        is_paid: false,
        ...over,
    };
}

const rewards = card({ id: "rewards", name: "Citi Rewards", last4: "1234" });
const miles = card({ id: "miles", name: "Citi PremierMiles", last4: "5678" });
const dbs = card({ id: "dbs", name: "DBS Altitude", bank: "DBS", last4: null });
const closed = card({ id: "old", bank: "UOB", last4: "9999", is_active: false });

describe("matchPaymentCard", () => {
    it("matches by last 4", () => {
        expect(
            matchPaymentCard(
                { card_name: "Citibank ••5678", merchant: "Citibank card" },
                [rewards, miles, dbs],
            ),
        ).toEqual({ status: "matched", card: miles });
    });

    it("matches by bank when the alert has no digits", () => {
        expect(
            matchPaymentCard(
                { card_name: "POSB card", merchant: "POSB card" },
                [rewards, dbs],
            ),
        ).toEqual({ status: "matched", card: dbs });
    });

    it("asks when two active cards share the bank", () => {
        expect(
            matchPaymentCard(
                { card_name: "Citi Rewards", merchant: "Citi Rewards" },
                [rewards, miles, dbs],
            ),
        ).toEqual({ status: "ambiguous", options: [rewards, miles] });
    });

    it("asks with every active card when nothing matches", () => {
        expect(
            matchPaymentCard(
                { card_name: "UOB ••9999", merchant: "UOB card" },
                [rewards, dbs, closed],
            ),
        ).toEqual({ status: "none", options: [rewards, dbs] });
    });
});

describe("a closed card that still owes", () => {
    const today = "2026-12-10";
    const owed = statement({ card_id: "old" });
    const alert = { card_name: "UOB ••9999", merchant: "UOB card" };

    it("matches the payment of its unpaid bill", () => {
        expect(
            matchPaymentCard(alert, [rewards, closed], [owed], today),
        ).toEqual({ status: "matched", card: closed });
    });

    it("stops matching once the bill is paid", () => {
        expect(
            matchPaymentCard(
                alert,
                [rewards, closed],
                [{ ...owed, is_paid: true }],
                today,
            ),
        ).toEqual({ status: "none", options: [rewards] });
    });

    it("is offered when a spend is for the amount it owes", () => {
        const hint = (statements: CreditCardStatement[]) =>
            findCardPaymentHint({
                item: {
                    merchant: "Transfer",
                    amount: 1500,
                    currency: "SGD",
                    source: null,
                } as never,
                cards: [rewards, closed],
                statements,
                isKnownShop: false,
                today,
            });
        expect(hint([owed])).toEqual({ kind: "amount", card: closed });
        expect(hint([{ ...owed, is_paid: true }])).toBeNull();
    });
});

describe("planStatementPayment", () => {
    const today = "2026-12-10";

    it("pays the oldest unpaid statement in full", () => {
        const plan = planStatementPayment(
            rewards,
            [
                statement({ id: "dec", card_id: "rewards", month: "2026-12" }),
                statement({ id: "nov", card_id: "rewards", month: "2026-11" }),
            ],
            1500,
            today,
        );
        expect(plan).toMatchObject({
            kind: "existing",
            statement: { id: "nov" },
            outcome: "paid",
            left: 0,
            extra: 0,
        });
    });

    it("part-pays when the payment is less than owed", () => {
        expect(
            planStatementPayment(
                rewards,
                [statement({ card_id: "rewards" })],
                1234.56,
                today,
            ),
        ).toMatchObject({ outcome: "partial", left: 265.44, extra: 0 });
    });

    it("marks paid and drops the extra when the payment is more than owed", () => {
        expect(
            planStatementPayment(
                rewards,
                [statement({ card_id: "rewards", statement_amount: 1820.4 })],
                2000,
                today,
            ),
        ).toMatchObject({ outcome: "over", left: 0, extra: 179.6 });
    });

    it("drafts the current cycle when there is no unpaid statement", () => {
        // Billing day 25: on 10 Dec the latest closed cycle is November.
        expect(
            planStatementPayment(
                rewards,
                [statement({ card_id: "miles" })],
                642.1,
                today,
            ),
        ).toEqual({ kind: "new", month: "2026-11", dueDate: "2026-12-18" });
    });

    it("tops up the current cycle's part-paid statement", () => {
        const partPaid = statement({
            card_id: "rewards",
            statement_amount: 842.5,
            is_paid: true,
            amount_paid: 500,
        });
        const pay = (amount: number) =>
            planStatementPayment(rewards, [partPaid], amount, today);
        expect(pay(342.5)).toEqual({
            kind: "existing",
            statement: partPaid,
            outcome: "paid",
            alreadyPaid: 500,
            left: 0,
            extra: 0,
        });
        expect(pay(100)).toMatchObject({ outcome: "partial", left: 242.5 });
        expect(pay(400)).toMatchObject({ outcome: "over", extra: 57.5 });
    });

    it("pays an unpaid statement before topping up a part-paid one", () => {
        expect(
            planStatementPayment(
                rewards,
                [
                    statement({
                        id: "nov",
                        card_id: "rewards",
                        is_paid: true,
                        amount_paid: 500,
                    }),
                    statement({ id: "oct", card_id: "rewards", month: "2026-10" }),
                ],
                100,
                today,
            ),
        ).toMatchObject({ statement: { id: "oct" }, alreadyPaid: 0 });
    });

    it("leaves a part-paid statement alone once a newer cycle has closed", () => {
        // Its balance has rolled into the November bill.
        expect(
            planStatementPayment(
                rewards,
                [
                    statement({
                        card_id: "rewards",
                        month: "2026-10",
                        is_paid: true,
                        amount_paid: 500,
                    }),
                ],
                100,
                today,
            ),
        ).toEqual({ kind: "new", month: "2026-11", dueDate: "2026-12-18" });
    });

    it("drafts the next month when the current cycle is already logged and paid", () => {
        expect(
            planStatementPayment(
                rewards,
                [statement({ card_id: "rewards", is_paid: true })],
                642.1,
                today,
            ),
        ).toEqual({ kind: "new", month: "2026-12", dueDate: "2027-01-18" });
    });
});

describe("paidStatementFields", () => {
    it("records a part payment, and a full or over payment as fully paid", () => {
        const s = { statement_amount: 1500 };
        expect(paidStatementFields(s, 1234.56)).toEqual({
            is_paid: true,
            amount_paid: 1234.56,
        });
        expect(paidStatementFields(s, 1500)).toEqual({
            is_paid: true,
            amount_paid: null,
        });
        expect(paidStatementFields(s, 2000)).toEqual({
            is_paid: true,
            amount_paid: null,
        });
    });

    it("adds to an earlier part payment", () => {
        const s = { statement_amount: 842.5, amount_paid: 500 };
        expect(paidStatementFields(s, 100.1).amount_paid).toBe(600.1);
        expect(paidStatementFields(s, 342.5).amount_paid).toBeNull();
        expect(paidStatementFields(s, 400).amount_paid).toBeNull();
    });
});
