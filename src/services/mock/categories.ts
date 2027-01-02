/** In-memory mock of the categories domain. */

import type {
    ArchiveCategoryInput,
    Category,
    CategoryArchive,
    CreateCategoryInput,
    RestoreCategoryInput,
    UpdateCategoryInput,
} from "../../types/finance";
import { mockCategories } from "../../data/mockSeedData";
import {
    findMemberBuffer,
    getActiveArchive,
    isBufferName,
    withoutArchivedAllocations,
} from "../../lib/categoryArchives";
import {
    categoryActionError,
    planCategoryArchive,
} from "../../lib/categoryArchivePlan";
import { getCurrentMonth } from "../../lib/dateUtils";
import { pastCategoriesAfterChange } from "../../lib/recurringItems";
import { isSpendableCategory } from "../../lib/financialFormulas";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";

export class CategoriesStore {
    constructor(private readonly ctx: MockContext) {}

    async getCategories(): Promise<Category[]> {
        return cloneDeep(this.ctx.state.categories);
    }

    async addCategory(input: CreateCategoryInput): Promise<Category> {
        const householdId =
            input.household_id ||
            this.ctx.state.household.id ||
            "hh-00000000-0001";
        const trimmedName = input.name.trim();
        const memberId = input.member_id ?? null;

        const duplicate = this.ctx.state.categories.some(
            (c) =>
                c.household_id === householdId &&
                (c.member_id ?? null) === memberId &&
                c.name.trim().toLowerCase() === trimmedName.toLowerCase(),
        );
        if (duplicate) {
            throw new Error(
                `A category named "${trimmedName}" already exists in this scope.`,
            );
        }

        const newCategory: Category = {
            id:
                typeof crypto !== "undefined" && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `cat-${Date.now()}`,
            household_id: householdId,
            member_id: memberId,
            name: trimmedName,
            color: input.color || "#64748B",
            icon: input.icon || "tag",
            is_system: input.is_system || false,
            group:
                input.group ??
                (isSpendableCategory(input.name) ? "spendable" : "allocation"),
        };
        this.ctx.state.categories.push(newCategory);
        this.ctx.persist();
        return cloneDeep(newCategory);
    }

    async updateCategory(
        id: string,
        updates: UpdateCategoryInput,
    ): Promise<Category> {
        const idx = this.ctx.state.categories.findIndex((c) => c.id === id);
        if (idx === -1) {
            throw new Error(`Category not found: ${id}`);
        }
        const current = this.ctx.state.categories[idx];
        const nextName =
            updates.name !== undefined ? updates.name.trim() : current.name;
        const scopeMemberId = current.member_id ?? null;

        if (updates.name !== undefined) {
            const duplicate = this.ctx.state.categories.some(
                (c) =>
                    c.id !== id &&
                    c.household_id === current.household_id &&
                    (c.member_id ?? null) === scopeMemberId &&
                    c.name.trim().toLowerCase() === nextName.toLowerCase(),
            );
            if (duplicate) {
                throw new Error(
                    `A category named "${nextName}" already exists in this scope.`,
                );
            }
        }

        const updated: Category = {
            ...current,
            name: nextName,
            color: updates.color !== undefined ? updates.color : current.color,
            icon: updates.icon !== undefined ? updates.icon : current.icon,
            group: updates.group !== undefined ? updates.group : current.group,
        };
        this.ctx.state.categories[idx] = updated;
        this.ctx.persist();
        return cloneDeep(updated);
    }

    /**
     * Mirrors `archive_category`. The demo has no sign-in, so it trusts
     * `member_id`; the database checks it.
     */
    async archiveCategory({
        category_id,
        member_id,
        replacement_category_id,
    }: ArchiveCategoryInput): Promise<CategoryArchive> {
        const { state } = this.ctx;
        const currentMonth = getCurrentMonth();
        const category = state.categories.find((c) => c.id === category_id);
        const existing = category && getActiveArchive(category, member_id);
        if (existing) return cloneDeep(existing);
        const plan = planCategoryArchive({
            categoryId: category_id,
            memberId: member_id,
            categories: state.categories,
            expenses: state.expenses,
            recurringItems: state.recurringItems,
            isMonthLocked: state.monthlyBudgets.some(
                (b) =>
                    b.owner_id === member_id &&
                    b.month === currentMonth &&
                    b.is_locked,
            ),
            currentMonth,
        });
        if (plan.problem || !category) {
            throw categoryActionError(plan.problem ?? "category_not_found");
        }
        if (plan.recurringItems.length > 0) {
            if (!replacement_category_id) {
                throw categoryActionError("replacement_required");
            }
            if (
                !plan.replacements.some((c) => c.id === replacement_category_id)
            ) {
                throw categoryActionError("replacement_invalid");
            }
        }
        for (const item of plan.recurringItems) {
            item.past_categories = pastCategoriesAfterChange(
                item,
                replacement_category_id!,
                plan.fromMonth,
            );
            item.category_id = replacement_category_id;
        }

        const profile = state.baseProfiles.find(
            (p) => p.owner_id === member_id,
        );
        const planned = state.baseAllocations.filter(
            (a) => a.profile_id === profile?.id,
        );
        const archive: CategoryArchive = {
            category_id,
            member_id,
            from_month: plan.fromMonth,
            restored_month: null,
            percentage:
                planned.find((a) => a.category_id === category_id)
                    ?.target_percentage ?? 0,
        };
        category.archives = [...(category.archives ?? []), archive];

        if (profile && planned.length > 0) {
            // The plan drops it right away, even when the months keep it a bit
            const bufferId = findMemberBuffer(state.categories, member_id)!.id;
            if (!planned.some((a) => a.category_id === bufferId)) {
                planned.push({
                    id: `alloc-${profile.id}-${bufferId}`,
                    profile_id: profile.id,
                    category_id: bufferId,
                    target_percentage: 0,
                });
            }
            state.baseAllocations = [
                ...state.baseAllocations.filter(
                    (a) => a.profile_id !== profile.id,
                ),
                ...withoutArchivedAllocations(
                    planned,
                    state.categories,
                    member_id,
                ),
            ];
        }
        this.moveMonthlyShares(category_id, member_id, plan.fromMonth);
        this.ctx.persist();
        return cloneDeep(archive);
    }

    /** From `fromMonth` on, unlocked months give the category's row to Buffer. */
    private moveMonthlyShares(
        categoryId: string,
        memberId: string,
        fromMonth: string,
    ): void {
        const { state } = this.ctx;
        const bufferId = findMemberBuffer(state.categories, memberId)!.id;
        for (const budget of state.monthlyBudgets) {
            if (
                budget.owner_id !== memberId ||
                budget.is_locked ||
                budget.month < fromMonth
            ) {
                continue;
            }
            const rows = state.monthlyBudgetCategories;
            const row = rows.find(
                (r) =>
                    r.monthly_budget_id === budget.id &&
                    r.category_id === categoryId,
            );
            if (!row) continue;
            state.monthlyBudgetCategories = rows.filter((r) => r !== row);
            const buffer = rows.find(
                (r) =>
                    r.monthly_budget_id === budget.id &&
                    r.category_id === bufferId,
            );
            if (buffer) {
                buffer.percentage =
                    Math.round((buffer.percentage + row.percentage) * 1e8) /
                    1e8;
                buffer.allocated_amount =
                    Math.round(
                        (buffer.allocated_amount + row.allocated_amount) * 100,
                    ) / 100;
            } else {
                state.monthlyBudgetCategories.push({
                    ...row,
                    category_id: bufferId,
                });
            }
        }
    }

    /** Mirrors `restore_category`: back from this month on, at 0%. */
    async restoreCategory({
        category_id,
        member_id,
    }: RestoreCategoryInput): Promise<void> {
        const { state } = this.ctx;
        const currentMonth = getCurrentMonth();
        const category = state.categories.find((c) => c.id === category_id);
        if (!category) throw categoryActionError("category_not_found");
        const archive = getActiveArchive(category, member_id);
        if (!archive) return;
        if (archive.from_month >= currentMonth) {
            category.archives = category.archives!.filter((a) => a !== archive);
        } else {
            archive.restored_month = currentMonth;
        }

        const profile = state.baseProfiles.find(
            (p) => p.owner_id === member_id,
        );
        const planned = state.baseAllocations.filter(
            (a) => a.profile_id === profile?.id,
        );
        // Without a plan yet, one row would hide the suggested one
        if (
            profile &&
            planned.length > 0 &&
            !planned.some((a) => a.category_id === category_id)
        ) {
            state.baseAllocations.push({
                id: `alloc-${profile.id}-${category_id}`,
                profile_id: profile.id,
                category_id,
                target_percentage: 0,
            });
        }
        for (const budget of state.monthlyBudgets) {
            const rows = state.monthlyBudgetCategories.filter(
                (r) => r.monthly_budget_id === budget.id,
            );
            if (
                budget.owner_id !== member_id ||
                budget.is_locked ||
                budget.month < currentMonth ||
                rows.length === 0 ||
                rows.some((r) => r.category_id === category_id)
            ) {
                continue;
            }
            state.monthlyBudgetCategories.push({
                id: `mbc-${budget.id}-${category_id}`,
                monthly_budget_id: budget.id,
                category_id,
                percentage: 0,
                allocated_amount: 0,
            });
        }
        this.ctx.persist();
    }

    /** Mirrors `category_was_used`. Rows at 0 don't count: every save writes one. */
    private wasUsed(category: Category): boolean {
        const { state } = this.ctx;
        const { id } = category;
        return (
            state.expenses.some(
                (e) => e.category_id === id || e.partner_category_id === id,
            ) ||
            state.recurringItems.some(
                (item) =>
                    item.category_id === id ||
                    item.past_categories?.some((p) => p.category_id === id),
            ) ||
            state.baseAllocations.some(
                (a) => a.category_id === id && a.target_percentage > 0,
            ) ||
            state.monthlyBudgetCategories.some(
                (r) =>
                    r.category_id === id &&
                    (r.percentage > 0 || r.allocated_amount > 0),
            ) ||
            (category.archives ?? []).some((a) => a.percentage > 0)
        );
    }

    async getUnusedCategoryIds(): Promise<string[]> {
        return this.ctx.state.categories
            .filter((c) => !isBufferName(c.name) && !this.wasUsed(c))
            .map((c) => c.id);
    }

    async deleteCategory(id: string): Promise<void> {
        const category = this.ctx.state.categories.find((c) => c.id === id);
        if (category && isBufferName(category.name)) {
            throw categoryActionError("buffer_category");
        }
        if (category && this.wasUsed(category)) {
            throw categoryActionError("category_in_use");
        }
        this.ctx.state.categories = this.ctx.state.categories.filter(
            (c) => c.id !== id,
        );
        // Its rows at 0 go too
        this.ctx.state.monthlyBudgetCategories =
            this.ctx.state.monthlyBudgetCategories.filter(
                (r) => r.category_id !== id,
            );
        this.ctx.state.baseAllocations = this.ctx.state.baseAllocations.filter(
            (a) => a.category_id !== id,
        );
        this.ctx.state.sharedCategoryRules =
            this.ctx.state.sharedCategoryRules?.filter(
                (r) => r.category_id !== id && r.source_category_id !== id,
            );
        this.ctx.persist();
    }

    async seedDefaultCategories(): Promise<Category[]> {
        this.ctx.state.categories = cloneDeep(mockCategories);
        this.ctx.persist();
        return cloneDeep(this.ctx.state.categories);
    }
}
