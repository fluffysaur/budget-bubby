import { describe, expect, it } from "vitest";
import { mockSeedData } from "../../../data/mockSeedData";
import { mockFinanceService as svc } from "../../mockFinanceService";

describe("piggy coin & expense two-way link", () => {
    it("links a coin to an expense and syncs deletes and amount updates", async () => {
        const householdId = mockSeedData.household.id;
        const memberId = mockSeedData.members[0].id;
        const categories = await svc.getCategories();
        const categoryId = categories[0].id;

        const piggy = await svc.createPiggyBank({
            household_id: householdId,
            owner_id: memberId,
            name: "Trip Jar",
            target_amount: 100,
        });

        const expense = await svc.addExpense({
            household_id: householdId,
            payer_id: memberId,
            category_id: categoryId,
            date: "2026-12-07",
            item: "Piggy: Trip Jar",
            amount: 25,
            is_shared: false,
            split_ratio: 0.5,
        });

        const coin = await svc.addPiggyCoin({
            household_id: householdId,
            piggy_id: piggy.id,
            member_id: memberId,
            expense_id: expense.id,
            amount: expense.amount,
            note: expense.item,
        });

        expect(coin.expense_id).toBe(expense.id);

        // Updating the expense amount syncs the coin amount
        await svc.updateExpense(expense.id, { amount: 30 });
        const afterUpdate = await svc.getPiggyBanks();
        expect(
            afterUpdate.coins.find((c) => c.id === coin.id)?.amount,
        ).toBe(30);

        // Deleting the coin deletes its linked expense
        await svc.deletePiggyCoin(coin.id);
        const afterCoinDelete = await svc.getPiggyBanks();
        expect(
            afterCoinDelete.coins.find((c) => c.id === coin.id),
        ).toBeUndefined();
        const expensesAfterCoinDelete = await svc.getExpenses();
        expect(
            expensesAfterCoinDelete.find((e) => e.id === expense.id),
        ).toBeUndefined();

        // Deleting the expense deletes its linked coin
        const expense2 = await svc.addExpense({
            household_id: householdId,
            payer_id: memberId,
            category_id: categoryId,
            date: "2026-12-07",
            item: "Piggy: Trip Jar",
            amount: 15,
            is_shared: false,
            split_ratio: 0.5,
        });
        const coin2 = await svc.addPiggyCoin({
            household_id: householdId,
            piggy_id: piggy.id,
            member_id: memberId,
            expense_id: expense2.id,
            amount: 15,
            note: expense2.item,
        });

        await svc.deleteExpense(expense2.id);
        const afterExpenseDelete = await svc.getPiggyBanks();
        expect(
            afterExpenseDelete.coins.find((c) => c.id === coin2.id),
        ).toBeUndefined();
    });

    it("keeps past coin-drop expenses when a piggy bank is deleted", async () => {
        const householdId = mockSeedData.household.id;
        const memberId = mockSeedData.members[0].id;
        const categories = await svc.getCategories();

        const piggy = await svc.createPiggyBank({
            household_id: householdId,
            owner_id: memberId,
            name: "Temp Jar",
            target_amount: 50,
        });
        const expense = await svc.addExpense({
            household_id: householdId,
            payer_id: memberId,
            category_id: categories[0].id,
            date: "2026-12-07",
            item: "Piggy: Temp Jar",
            amount: 10,
            is_shared: false,
            split_ratio: 0.5,
        });
        await svc.addPiggyCoin({
            household_id: householdId,
            piggy_id: piggy.id,
            member_id: memberId,
            expense_id: expense.id,
            amount: 10,
        });

        await svc.deletePiggyBank(piggy.id);
        const expenses = await svc.getExpenses();
        expect(expenses.find((e) => e.id === expense.id)).toBeDefined();
    });
});
