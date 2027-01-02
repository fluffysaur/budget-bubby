/**
 * A spend linked to a recurring item, through the demo store: what each month
 * counts, and what undoing or deleting puts back (#508).
 */

import { beforeEach, describe, expect, it } from "vitest";
import { mockFinanceService as service } from "../src/services/mockFinanceService";
import {
    clearPendingMutations,
    confirmInboxItem,
    undoInboxItem,
} from "../src/services/offlineSyncQueue";
import type {
    CreateExpenseInput,
    CreateRecurringItemInput,
    InboxItem,
} from "../src/types/finance";

const HH = "hh-00000000-0001";
const ME = "mem-00000000-0011";
const MONTH = "2026-10";

const ownCategories = async (month = MONTH) =>
    (await service.getMonthlyBudget(month, ME)).categories;

const spendCategoryId = async () =>
    (await ownCategories()).find((c) => c.allocated_amount > 0)!.category_id;

async function spentIn(categoryId: string, month = MONTH): Promise<number> {
    return (await ownCategories(month)).find(
        (c) => c.category_id === categoryId,
    )!.actualSpent!;
}

const addItem = (input: Partial<CreateRecurringItemInput>) =>
    service.addRecurringItem({
        household_id: HH,
        owner_id: ME,
        type: "subscription",
        name: "Demo Plan",
        amount: 20,
        frequency: "monthly",
        due_day: 15,
        ...input,
    } as CreateRecurringItemInput);

const spend = (input: Partial<CreateExpenseInput>) =>
    service.addExpense({
        household_id: HH,
        payer_id: ME,
        date: `${MONTH}-15`,
        item: "Demo Plan",
        amount: 23,
        is_shared: false,
        ...input,
    } as CreateExpenseInput);

describe("a spend linked to a recurring item (demo store)", () => {
    let categoryId: string;

    beforeEach(async () => {
        localStorage.clear();
        service.resetData();
        clearPendingMutations();
        categoryId = await spendCategoryId();
    });

    it("counts the real amount instead of the planned one, until it's gone", async () => {
        const before = await spentIn(categoryId);
        const item = await addItem({ category_id: categoryId });
        expect(await spentIn(categoryId)).toBeCloseTo(before + 20);

        const paid = await spend({
            category_id: categoryId,
            recurring_item_id: item.id,
            recurring_due_on: `${MONTH}-15`,
        });
        expect(await spentIn(categoryId)).toBeCloseTo(before + 23);

        await service.updateExpense(paid.id, {
            recurring_item_id: null,
            recurring_due_on: null,
        });
        expect(await spentIn(categoryId)).toBeCloseTo(before + 43);

        await service.deleteExpense(paid.id);
        expect(await spentIn(categoryId)).toBeCloseTo(before + 20);
    });

    it("counts two charges for the same due date", async () => {
        const before = await spentIn(categoryId);
        const item = await addItem({ category_id: categoryId });
        const link = {
            category_id: categoryId,
            recurring_item_id: item.id,
            recurring_due_on: `${MONTH}-15`,
        };
        await spend(link);
        await spend({ ...link, amount: 5 });
        expect(await spentIn(categoryId)).toBeCloseTo(before + 28);
    });

    it("adds nothing for a yearly item, which is already spread out", async () => {
        const item = await addItem({
            category_id: categoryId,
            frequency: "annually",
            amount: 120,
            payment_month: 10,
        });
        const before = await spentIn(categoryId);
        await spend({
            category_id: categoryId,
            amount: 120,
            recurring_item_id: item.id,
            recurring_due_on: `${MONTH}-15`,
        });
        expect(await spentIn(categoryId)).toBeCloseTo(before);
    });

    it("attaches payments to their item, and keeps the spends when it's deleted", async () => {
        const item = await addItem({ category_id: categoryId });
        const paid = await spend({
            category_id: categoryId,
            recurring_item_id: item.id,
            recurring_due_on: `${MONTH}-15`,
        });
        const withPayments = (await service.getRecurringItems()).find(
            (i) => i.id === item.id,
        );
        expect(withPayments?.payments?.map((p) => p.expense_id)).toEqual([
            paid.id,
        ]);

        await service.deleteRecurringItem(item.id);
        const kept = (await service.getExpenses()).find(
            (e) => e.id === paid.id,
        );
        expect(kept).toMatchObject({ amount: 23, recurring_item_id: null });
    });

    it("keeps the link through a sort, and undo brings the plan back", async () => {
        const before = await spentIn(categoryId);
        const item = await addItem({ category_id: categoryId });
        const inboxItem: InboxItem = {
            id: "link-1",
            household_id: HH,
            member_id: ME,
            merchant: "Demo Plan",
            merchant_key: "demo plan",
            amount: 23,
            currency: "SGD",
            captured_at: `${MONTH}-15T04:00:00Z`,
            status: "pending",
        };
        service.inbox.setItems([inboxItem]);
        await confirmInboxItem("link-1", {
            household_id: HH,
            payer_id: ME,
            category_id: categoryId,
            date: `${MONTH}-15`,
            item: "Demo Plan",
            amount: 23,
            is_shared: false,
            recurring_item_id: item.id,
            recurring_due_on: `${MONTH}-15`,
        } as CreateExpenseInput);
        expect(await spentIn(categoryId)).toBeCloseTo(before + 23);

        await undoInboxItem("link-1");
        expect(await spentIn(categoryId)).toBeCloseTo(before + 20);
    });
});
