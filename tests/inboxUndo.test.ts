import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockFinanceService as service } from "../src/services/mockFinanceService";
import {
    clearPendingMutations,
    confirmInboxItem,
    flushOutbox,
    getPendingMutations,
    setNetworkOverride,
    undoInboxItem,
} from "../src/services/offlineSyncQueue";
import type { CreateExpenseInput, InboxItem } from "../src/types/finance";

const base: InboxItem = {
    id: "x1",
    household_id: "hh-00000000-0001",
    member_id: "mem-00000000-0011",
    merchant: "Grab Food",
    merchant_key: "grab food",
    amount: 12.5,
    currency: "SGD",
    captured_at: "2026-11-20T04:00:00Z",
    status: "pending",
};

const input = {
    household_id: base.household_id,
    payer_id: base.member_id,
    category_id: null,
    date: "2026-11-20",
    amount: 12.5,
    item: "Dinner",
    is_shared: false,
} as unknown as CreateExpenseInput;

const statusOf = async () =>
    (await service.getInboxItems("pending")).items.map((i) => i.id);

describe("undoing a sorted item (demo store)", () => {
    beforeEach(() => {
        localStorage.clear();
        service.resetData();
        service.inbox.setItems([base]);
    });

    it("takes away the expense a save made", async () => {
        const id = await service.confirmInboxItem("x1", input);
        expect(await statusOf()).toEqual([]);
        await service.undoInboxItem("x1");
        expect(await statusOf()).toEqual(["x1"]);
        expect((await service.getExpenses()).some((e) => e.id === id)).toBe(
            false,
        );
        // Undoing twice changes nothing
        await service.undoInboxItem("x1");
        expect(await statusOf()).toEqual(["x1"]);
    });

    it("refuses once the expense is settled, and leaves it alone", async () => {
        const id = await service.confirmInboxItem("x1", input);
        await service.updateExpense(id, { settled: true });
        await expect(service.undoInboxItem("x1")).rejects.toThrow(
            /changed since/,
        );
        expect(await statusOf()).toEqual([]);
        expect((await service.getExpenses()).some((e) => e.id === id)).toBe(
            true,
        );
    });

    it("refuses once someone edited the expense, and leaves it alone", async () => {
        const id = await service.confirmInboxItem("x1", input);
        await service.updateExpense(id, { remarks: "Fixed by Sam" });
        await expect(service.undoInboxItem("x1")).rejects.toThrow(
            /changed since/,
        );
        expect(
            (await service.getExpenses()).find((e) => e.id === id)?.remarks,
        ).toBe("Fixed by Sam");
    });

    it("'Keep new' updates the logged expense, keeps its notes, and reverses", async () => {
        const logged = await service.addExpense({
            ...input,
            item: "Food",
            remarks: "Typed by hand",
            tags: ["Supper"],
        });
        const count = (await service.getExpenses()).length;
        await service.replaceLoggedExpense("x1", logged.id, {
            ...input,
            item: "Grab Dinner",
            amount: 13,
        });
        const find = async () =>
            (await service.getExpenses()).find((e) => e.id === logged.id);
        expect(await find()).toMatchObject({
            item: "Grab Dinner",
            amount: 13,
            remarks: "Typed by hand",
            tags: ["Supper"],
        });
        expect(await service.getExpenses()).toHaveLength(count);

        await service.undoInboxItem("x1");
        expect(await find()).toMatchObject({ item: "Food", amount: 12.5 });
        expect(await statusOf()).toEqual(["x1"]);
    });

    it("puts a part-paid statement back to unpaid", async () => {
        const open = (await service.getCreditCardStatements()).find(
            (s) => !s.is_paid && Number(s.statement_amount) > 100,
        )!;
        service.inbox.setItems([{ ...base, kind: "card_payment", amount: 100 }]);
        await service.confirmCardPayment("x1", {
            cardId: open.card_id,
            statementId: open.id,
            newMonth: null,
            newDueDate: null,
        });
        const find = async () =>
            (await service.getCreditCardStatements()).find(
                (s) => s.id === open.id,
            );
        expect(await find()).toMatchObject({ amount_paid: 100 });
        await service.undoInboxItem("x1");
        expect(await find()).toMatchObject({
            is_paid: false,
            amount_paid: open.amount_paid ?? null,
        });
        expect(await statusOf()).toEqual(["x1"]);
    });

    it("removes a statement the payment created", async () => {
        const [card] = await service.getCreditCards();
        const before = (await service.getCreditCardStatements()).length;
        service.inbox.setItems([{ ...base, kind: "card_payment", amount: 100 }]);
        await service.confirmCardPayment("x1", {
            cardId: card.id,
            statementId: null,
            newMonth: "2031-01",
            newDueDate: "2031-02-05",
        });
        expect(await service.getCreditCardStatements()).toHaveLength(before + 1);
        await service.undoInboxItem("x1");
        expect(await service.getCreditCardStatements()).toHaveLength(before);
    });

    it("remembers 'Keep both', and forgets it on undo", async () => {
        const flag = async () =>
            (await service.getInboxItems("pending")).items[0]
                .duplicate_dismissed;
        await service.dismissInboxDuplicate(["x1"], true);
        expect(await flag()).toBe(true);
        await service.dismissInboxDuplicate(["x1"], false);
        expect(await flag()).toBe(false);
    });
});

describe("undoing a save that is still waiting offline", () => {
    beforeEach(() => {
        localStorage.clear();
        service.resetData();
        clearPendingMutations();
        return () => {
            setNetworkOverride(null);
            clearPendingMutations();
            vi.restoreAllMocks();
        };
    });
    const waitingIds = () =>
        getPendingMutations().map((m) => m.payload.itemId);

    it("drops only that item's save, without the server", async () => {
        const undo = vi.spyOn(service, "undoInboxItem");
        setNetworkOverride(false);
        await confirmInboxItem("x1", input);
        await confirmInboxItem("x2", input);
        await undoInboxItem("x1");
        expect(waitingIds()).toEqual(["x2"]);
        expect(undo).not.toHaveBeenCalled();
    });

    it("also undoes on the server when the save may have arrived", async () => {
        vi.spyOn(service, "confirmInboxItem").mockRejectedValueOnce(
            new Error("Failed to fetch"),
        );
        vi.spyOn(console, "warn").mockImplementation(() => {});
        const undo = vi
            .spyOn(service, "undoInboxItem")
            .mockRejectedValueOnce(new Error("Failed to fetch"))
            .mockResolvedValueOnce(undefined);
        setNetworkOverride(true);
        await confirmInboxItem("x1", input);
        expect(waitingIds()).toEqual(["x1"]);

        // Not undone: the save must still go through
        await expect(undoInboxItem("x1")).rejects.toThrow();
        expect(waitingIds()).toEqual(["x1"]);

        await undoInboxItem("x1");
        expect(undo).toHaveBeenCalledTimes(2);
        expect(waitingIds()).toEqual([]);
    });

    it("waits for a replay in progress, then undoes on the server", async () => {
        const calls: string[] = [];
        vi.spyOn(service, "undoInboxItem").mockImplementation(async () => {
            calls.push("undo");
        });
        setNetworkOverride(false);
        await confirmInboxItem("x1", input);
        const flushing = flushOutbox({
            confirmInboxItem: async () => {
                await new Promise((r) => setTimeout(r, 120));
                calls.push("confirm");
                return "e1";
            },
        });
        await undoInboxItem("x1");
        await flushing;
        expect(calls).toEqual(["confirm", "undo"]);
    });
});
