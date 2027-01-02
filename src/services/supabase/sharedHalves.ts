/** Supabase queries for sorting your half of shared spends (#514). */

import type {
    DeleteSharedCategoryRuleInput,
    Expense,
    SetSharedCategoryRuleInput,
    SharedCategoryRule,
    SortSharedHalfInput,
    UnsortedHalvesFilter,
} from "../../types/finance";
import {
    HALF_ACTION_MESSAGES,
    HalfActionError,
    type HalfActionProblem,
} from "../../lib/inbox/yourHalf";
import { isMissingRelationError } from "../../lib/supabaseErrors";
import { fetchAllPages, type PaginatableQuery } from "./shared";
import type { SupabaseContext } from "./context";

/** Database refusals, such as `no_half_to_sort`, in words. */
function toActionError(error: { message?: string }): unknown {
    const problem = error.message ?? "";
    return problem in HALF_ACTION_MESSAGES
        ? new HalfActionError(problem as HalfActionProblem)
        : error;
}

export class SharedHalvesStore {
    constructor(private readonly ctx: SupabaseContext) {}

    /** Any month. Callers ask only once `shared_sort_since` exists. */
    async getUnsortedHalves({
        member_id,
        since,
        category_ids,
    }: UnsortedHalvesFilter): Promise<Expense[]> {
        if (category_ids.length === 0) return [];
        const client = this.ctx.getClient();
        return fetchAllPages<Expense>(
            () =>
                client
                    .from("expenses")
                    .select("*")
                    .eq("is_shared", true)
                    .neq("payer_id", member_id)
                    .is("goal_id", null)
                    .is("partner_category_id", null)
                    .in("category_id", category_ids)
                    .gte("created_at", since)
                    .order("date", { ascending: false })
                    .order("id") as unknown as PaginatableQuery<Expense>,
        );
    }

    async sortSharedHalf(input: SortSharedHalfInput): Promise<Expense> {
        const { data, error } = await this.ctx
            .getClient()
            .rpc("sort_shared_half", {
                p_expense_id: input.expense_id,
                p_member_id: input.member_id,
                p_category_id: input.category_id,
            });
        if (error) throw toActionError(error);
        return data as Expense;
    }

    /** None while the live DB lacks the table. */
    async getSharedCategoryRules(
        memberId: string,
    ): Promise<SharedCategoryRule[]> {
        const { data, error } = await this.ctx
            .getClient()
            .from("shared_category_rules")
            .select("member_id, source_category_id, category_id, updated_at")
            .eq("member_id", memberId);
        if (error) {
            if (isMissingRelationError(error)) return [];
            throw error;
        }
        return (data ?? []) as SharedCategoryRule[];
    }

    async setSharedCategoryRule(
        input: SetSharedCategoryRuleInput,
    ): Promise<string[]> {
        const { data, error } = await this.ctx
            .getClient()
            .rpc("set_shared_category_rule", {
                p_member_id: input.member_id,
                p_source_category_id: input.source_category_id,
                p_category_id: input.category_id,
            });
        if (error) throw toActionError(error);
        return (data ?? []) as string[];
    }

    async deleteSharedCategoryRule(
        input: DeleteSharedCategoryRuleInput,
    ): Promise<void> {
        const { error } = await this.ctx
            .getClient()
            .from("shared_category_rules")
            .delete()
            .eq("member_id", input.member_id)
            .eq("source_category_id", input.source_category_id);
        if (error) throw error;
    }
}
