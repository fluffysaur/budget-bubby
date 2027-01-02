/** In-memory mock of the expenses domain. */

import type {
    CreateExpenseInput,
    Expense,
    ExpenseFilter,
    UpdateExpenseInput,
} from "../../types/finance";
import {
    getCurrentSingaporeTime,
    extractTimeFromISO,
} from "../../lib/dateUtils";
import {
    getFilterCategoryIds,
    getFilterMonthRange,
    getFilterTags,
} from "../../lib/expenseFilter";
import { recurringLinkFields } from "../../lib/recurringLinks";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";
import { resolvePartnerCategory } from "../../lib/inbox/yourHalf";
import { MOCK_CURRENT_MEMBER_ID } from "../inbox/mockInboxStore";
import type { FinanceService } from "../financeService";
import {
    normalizeExpenseTag,
    normalizeExpenseTags,
} from "../../lib/expenseFormDraft";

export class ExpensesStore {
    constructor(
        private readonly ctx: MockContext,
        private readonly peers: () => FinanceService,
    ) {}

    async getExpenses(filter?: ExpenseFilter): Promise<Expense[]> {
        let result = [...this.ctx.state.expenses];

        const { startMonth, endMonth } = getFilterMonthRange(filter);
        if (startMonth || endMonth) {
            result = result.filter((e) => {
                const m = e.date.slice(0, 7);
                if (startMonth && m < startMonth) return false;
                if (endMonth && m > endMonth) return false;
                return true;
            });
        }
        const categoryIds = getFilterCategoryIds(filter);
        if (categoryIds.length > 0) {
            result = result.filter((e) =>
                categoryIds.includes(e.category_id ?? ""),
            );
        }
        if (filter?.payerId) {
            result = result.filter((e) => e.payer_id === filter.payerId);
        }
        if (filter?.isShared !== undefined) {
            result = result.filter((e) => e.is_shared === filter.isShared);
        }
        if (filter?.settled !== undefined) {
            result = result.filter((e) => e.settled === filter.settled);
        }
        const filterTags = getFilterTags(filter);
        if (filterTags.length > 0) {
            const tagSet = new Set(filterTags.map((t) => t.toLowerCase()));
            result = result.filter(
                (e) =>
                    e.tags &&
                    e.tags.some((t) =>
                        tagSet.has(normalizeExpenseTag(t).toLowerCase()),
                    ),
            );
        }
        if (filter?.goalId) {
            result = result.filter((e) => e.goal_id === filter.goalId);
        }
        if (filter?.search) {
            const query = filter.search.toLowerCase();
            result = result.filter(
                (e) =>
                    e.item.toLowerCase().includes(query) ||
                    (e.remarks && e.remarks.toLowerCase().includes(query)) ||
                    (e.tags &&
                        e.tags.some((t) => t.toLowerCase().includes(query))),
            );
        }

        // Sorting
        const sortBy = filter?.sortBy || "date";
        const sortOrder = filter?.sortOrder || "desc";
        result.sort((a, b) => {
            let comparison = 0;
            if (sortBy === "date") {
                comparison = a.date.localeCompare(b.date);
                if (comparison === 0) {
                    const timeA =
                        a.time ||
                        (a.created_at ? extractTimeFromISO(a.created_at) : "");
                    const timeB =
                        b.time ||
                        (b.created_at ? extractTimeFromISO(b.created_at) : "");
                    comparison = timeA.localeCompare(timeB);
                }
                if (comparison === 0 && a.created_at && b.created_at) {
                    comparison = a.created_at.localeCompare(b.created_at);
                }
            } else if (sortBy === "amount") {
                comparison = a.amount - b.amount;
            } else if (sortBy === "category") {
                const catA =
                    this.ctx.state.categories.find(
                        (c) => c.id === a.category_id,
                    )?.name || "";
                const catB =
                    this.ctx.state.categories.find(
                        (c) => c.id === b.category_id,
                    )?.name || "";
                comparison = catA.localeCompare(catB);
            } else if (sortBy === "payer") {
                comparison = a.payer_id.localeCompare(b.payer_id);
            }
            return sortOrder === "desc" ? -comparison : comparison;
        });

        // Pagination
        if (filter?.page && filter?.pageSize) {
            const start = (filter.page - 1) * filter.pageSize;
            result = result.slice(start, start + filter.pageSize);
        }

        return cloneDeep(result);
    }

    /** What the database trigger does with My Category on every write. */
    private settlePartnerCategory(
        expense: Expense,
        previous: Expense | null,
    ): void {
        const { members, sharedCategoryRules, categories } = this.ctx.state;
        const actor = members.find((m) => m.id === MOCK_CURRENT_MEMBER_ID);
        const resolved = resolvePartnerCategory(
            expense,
            previous,
            actor?.id ?? null,
            sharedCategoryRules ?? [],
            categories,
        );
        delete expense.partner_category_origin;
        Object.assign(expense, resolved);
    }

    async addExpense(input: CreateExpenseInput): Promise<Expense> {
        const newExpense: Expense = {
            id:
                input.id ||
                `exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            household_id: input.household_id || this.ctx.state.household.id,
            payer_id: input.payer_id,
            category_id: input.category_id || null,
            partner_category_id: input.is_shared
                ? (input.partner_category_id ?? null)
                : null,
            date: input.date,
            time:
                input.time === null
                    ? null
                    : input.time || getCurrentSingaporeTime(),
            item: input.item,
            amount: Math.round(input.amount * 100) / 100,
            remarks: input.remarks || null,
            is_shared: input.is_shared,
            split_ratio: input.split_ratio ?? 0.5,
            settled: false,
            tags: normalizeExpenseTags(input.tags),
            goal_id: input.goal_id || null,
            ...recurringLinkFields(input),
            original_amount:
                input.original_amount !== undefined
                    ? input.original_amount
                    : null,
            original_currency: input.original_currency || "SGD",
            exchange_rate:
                input.exchange_rate !== undefined ? input.exchange_rate : null,
            created_at: new Date().toISOString(),
        };

        this.settlePartnerCategory(newExpense, null);

        // Auto-record daily check-in
        await this.peers().recordDailyCheckin(
            newExpense.payer_id,
            newExpense.date,
            "expense",
        );

        this.ctx.state.expenses.unshift(newExpense);
        this.ctx.persist();
        return cloneDeep(newExpense);
    }

    async updateExpense(
        id: string,
        updates: UpdateExpenseInput,
    ): Promise<Expense> {
        const expense = this.ctx.state.expenses.find((e) => e.id === id);
        if (!expense) {
            throw new Error(`Expense with id "${id}" not found`);
        }

        const previous = { ...expense };
        Object.assign(expense, {
            ...updates,
            ...(updates.tags !== undefined
                ? { tags: normalizeExpenseTags(updates.tags) }
                : {}),
        });
        this.settlePartnerCategory(expense, previous);
        if (updates.amount !== undefined && this.ctx.state.piggyCoins) {
            for (const coin of this.ctx.state.piggyCoins) {
                if (coin.expense_id === id) {
                    coin.amount = expense.amount;
                }
            }
        }
        this.ctx.persist();
        return cloneDeep(expense);
    }

    async bulkAddExpenses(expenses: CreateExpenseInput[]): Promise<Expense[]> {
        const created: Expense[] = [];
        for (const input of expenses) {
            const exp = await this.addExpense(input);
            created.push(exp);
        }
        return created;
    }

    async deleteExpense(id: string): Promise<void> {
        const expense = this.ctx.state.expenses.find((e) => e.id === id);
        if (!expense) {
            return;
        }
        this.ctx.state.expenses = this.ctx.state.expenses.filter(
            (e) => e.id !== id,
        );
        if (this.ctx.state.piggyCoins) {
            this.ctx.state.piggyCoins = this.ctx.state.piggyCoins.filter(
                (c) => c.expense_id !== id,
            );
        }
        this.ctx.persist();
    }
}
