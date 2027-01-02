/** In-memory mock of sorting your half of shared spends (#514). */

import type {
    DeleteSharedCategoryRuleInput,
    Expense,
    SetSharedCategoryRuleInput,
    SharedCategoryRule,
    SortSharedHalfInput,
    UnsortedHalvesFilter,
} from "../../types/finance";
import { getActiveArchive } from "../../lib/categoryArchives";
import { getCurrentMonth } from "../../lib/dateUtils";
import {
    findHalvesToSort,
    HalfActionError,
    hasCategory,
} from "../../lib/inbox/yourHalf";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";

/**
 * Mirrors the database functions. The demo has no sign-in, so it trusts
 * `member_id`; the database checks it.
 */
export class SharedHalvesStore {
    constructor(private readonly ctx: MockContext) {}

    async getUnsortedHalves({
        member_id,
        since,
        category_ids,
    }: UnsortedHalvesFilter): Promise<Expense[]> {
        return cloneDeep(
            this.ctx.state.expenses.filter(
                (e) =>
                    e.is_shared &&
                    e.payer_id !== member_id &&
                    !e.goal_id &&
                    !e.partner_category_id &&
                    category_ids.includes(e.category_id ?? "") &&
                    Date.parse(e.created_at ?? "") >= Date.parse(since),
            ),
        );
    }

    async sortSharedHalf({
        expense_id,
        member_id,
        category_id,
    }: SortSharedHalfInput): Promise<Expense> {
        const { expenses, categories } = this.ctx.state;
        const expense = expenses.find((e) => e.id === expense_id);
        if (!expense) throw new HalfActionError("expense_not_found");
        if (
            !expense.is_shared ||
            expense.goal_id ||
            expense.payer_id === member_id
        ) {
            throw new HalfActionError("no_half_to_sort");
        }
        const month = expense.date.slice(0, 7);
        if (
            category_id &&
            !hasCategory(category_id, member_id, month, categories)
        ) {
            throw new HalfActionError("category_not_yours");
        }
        this.file(expense, category_id);
        this.ctx.persist();
        return cloneDeep(expense);
    }

    /** As the trigger does when the member it belongs to sets it. */
    private file(expense: Expense, categoryId: string | null): void {
        // Picking the same one again keeps where it came from
        if (expense.partner_category_id === categoryId) return;
        expense.partner_category_id = categoryId;
        if (categoryId) expense.partner_category_origin = "member";
        else delete expense.partner_category_origin;
    }

    async getSharedCategoryRules(
        memberId: string,
    ): Promise<SharedCategoryRule[]> {
        return cloneDeep(
            (this.ctx.state.sharedCategoryRules ?? []).filter(
                (r) => r.member_id === memberId,
            ),
        );
    }

    async setSharedCategoryRule(
        input: SetSharedCategoryRuleInput,
    ): Promise<string[]> {
        const { state } = this.ctx;
        const { member_id, source_category_id, category_id } = input;
        if (!state.categories.some((c) => c.id === source_category_id)) {
            throw new HalfActionError("category_not_found");
        }
        const category = state.categories.find((c) => c.id === category_id);
        if (
            !category ||
            category_id === source_category_id ||
            !hasCategory(
                category_id,
                member_id,
                getCurrentMonth(),
                state.categories,
            ) ||
            getActiveArchive(category, member_id)
        ) {
            throw new HalfActionError("category_not_yours");
        }
        await this.deleteSharedCategoryRule(input);
        state.sharedCategoryRules!.push({
            member_id,
            source_category_id,
            category_id,
            updated_at: new Date().toISOString(),
        });

        const waiting = findHalvesToSort(
            state.expenses.filter((e) => e.category_id === source_category_id),
            state.categories,
            state.members.find((m) => m.id === member_id),
        ).filter((e) =>
            hasCategory(
                category_id,
                member_id,
                e.date.slice(0, 7),
                state.categories,
            ),
        );
        for (const expense of waiting) this.file(expense, category_id);
        this.ctx.persist();
        return waiting.map((e) => e.id);
    }

    async deleteSharedCategoryRule({
        member_id,
        source_category_id,
    }: DeleteSharedCategoryRuleInput): Promise<void> {
        const { state } = this.ctx;
        state.sharedCategoryRules = (state.sharedCategoryRules ?? []).filter(
            (r) =>
                r.member_id !== member_id ||
                r.source_category_id !== source_category_id,
        );
        this.ctx.persist();
    }
}
