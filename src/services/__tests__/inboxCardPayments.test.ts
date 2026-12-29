import { describe, it, expect, beforeEach, vi } from "vitest";
import { MockInboxStore } from "../inbox/mockInboxStore";
import { summarizeInbox } from "../inbox/inboxSummary";
import type {
    CreditCardStatement,
    InboxItem,
    UpsertCreditCardStatementInput,
} from "../../types/finance";

// Made-up cards, statements and amounts (#426).
function item(over: Partial<InboxItem>): InboxItem {
    return {
        id: "pay-1",
        household_id: "hh",
        member_id: "mem-00000000-0011",
        merchant: "Citi Rewards",
        merchant_key: "citi rewards",
        amount: 1234.56,
        currency: "SGD",
        card_name: "Citi Rewards ••1234",
        captured_at: "2026-12-10T01:00:00.000Z",
        status: "pending",
        kind: "card_payment",
        ...over,
    };
}

function makeStore(statements: CreditCardStatement[]) {
    const addExpense = vi.fn();
    const upsert = vi.fn(
        async (input: UpsertCreditCardStatementInput) =>
            ({
                household_id: "hh",
                id: input.id ?? "new-statement",
                ...input,
            }) as CreditCardStatement,
    );
    const store = new MockInboxStore(addExpense, {
        get: async () => statements,
        upsert,
        remove: vi.fn(),
    });
    return { store, addExpense, upsert };
}

const nov: CreditCardStatement = {
    id: "nov",
    card_id: "rewards",
    household_id: "hh",
    month: "2026-11",
    statement_amount: 1500,
    due_date: "2026-12-18",
    is_paid: false,
};

describe("MockInboxStore.confirmCardPayment", () => {
    beforeEach(() => localStorage.clear());

    it("part-pays the statement and never adds an expense", async () => {
        const { store, addExpense, upsert } = makeStore([nov]);
        store.setItems([item({})]);
        const id = await store.confirmCardPayment("pay-1", {
            cardId: "rewards",
            statementId: "nov",
        });
        expect(id).toBe("nov");
        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                id: "nov",
                is_paid: true,
                amount_paid: 1234.56,
            }),
        );
        expect(addExpense).not.toHaveBeenCalled();
        const { items } = await store.getInboxItems("confirmed");
        expect(items[0]).toMatchObject({
            card_id: "rewards",
            statement_id: "nov",
        });
    });

    it("adds a second payment to a part-paid statement", async () => {
        const { store, upsert } = makeStore([
            { ...nov, is_paid: true, amount_paid: 265.44 },
        ]);
        store.setItems([item({})]);
        await store.confirmCardPayment("pay-1", {
            cardId: "rewards",
            statementId: "nov",
        });
        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                id: "nov",
                is_paid: true,
                amount_paid: null,
            }),
        );
    });

    it("creates a paid statement for the payment when asked", async () => {
        const { store, upsert } = makeStore([]);
        store.setItems([item({})]);
        await store.confirmCardPayment("pay-1", {
            cardId: "rewards",
            newMonth: "2026-12",
            newDueDate: "2027-01-18",
        });
        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                card_id: "rewards",
                month: "2026-12",
                due_date: "2027-01-18",
                statement_amount: 1234.56,
                is_paid: true,
                amount_paid: null,
            }),
        );
    });

    it("refuses expenses, paid statements and missing statements", async () => {
        const { store } = makeStore([{ ...nov, is_paid: true }]);
        store.setItems([item({}), item({ id: "exp", kind: "expense" })]);
        await expect(
            store.confirmCardPayment("exp", { cardId: "rewards", statementId: "nov" }),
        ).rejects.toThrow("not_a_card_payment");
        await expect(
            store.confirmCardPayment("pay-1", { cardId: "rewards", statementId: "nov" }),
        ).rejects.toThrow("statement_already_paid");
        await expect(
            store.confirmCardPayment("pay-1", { cardId: "rewards" }),
        ).rejects.toThrow("statement_required");
    });
});

describe("summarizeInbox", () => {
    it("counts card payments as to sort but not toward the spend total", () => {
        const summary = summarizeInbox([
            { amount: 12.5, currency: "SGD", captured_at: "2026-12-10T01:00:00Z" },
            {
                amount: 1234.56,
                currency: "SGD",
                captured_at: "2026-12-09T01:00:00Z",
                kind: "card_payment",
            },
        ]);
        expect(summary.pendingCount).toBe(2);
        expect(summary.pendingTotalSgd).toBe(12.5);
    });
});
