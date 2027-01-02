/**
 * What archiving a category would do, worked out before asking (#513).
 *
 * The mock service follows this plan; on Supabase `archive_category` applies
 * the same rules, and its answer is the one that counts.
 */

import type { Category, Expense, RecurringItem } from "../types/finance";
import {
    findMemberBuffer,
    getActiveArchive,
    isBufferName,
} from "./categoryArchives";
import { addMonths, formatMonth, getCurrentMonth } from "./dateUtils";
import {
    filterCategoriesForMember,
    getExpenseCategoryForMember,
} from "./financialFormulas";
import { isSpendType } from "./recurringItems";

/** Why a category can't be archived or deleted, as the database reports it. */
export const CATEGORY_ACTION_MESSAGES = {
    category_not_found: "This category no longer exists.",
    not_own_member: "You can only change your own categories.",
    category_not_yours: "This category belongs to someone else.",
    category_archived: "This category is already archived.",
    buffer_category: "Buffer can't be archived or deleted.",
    buffer_missing: "Add a Buffer category first.",
    replacement_required: "Pick a category for your recurring items first.",
    replacement_invalid: "Pick another one of your categories.",
    category_in_use: "This category was used before, so it can't be deleted.",
} as const;

export type CategoryActionProblem = keyof typeof CATEGORY_ACTION_MESSAGES;

export function categoryActionError(problem: CategoryActionProblem): Error {
    return new Error(CATEGORY_ACTION_MESSAGES[problem]);
}

export interface CategoryArchivePlan {
    /** Set when it can't be archived. */
    problem: CategoryActionProblem | null;
    /** First month without the category: this one, or next month if in use. */
    fromMonth: string;
    startsThisMonth: boolean;
    /** The member's own items to move: a replacement is required if any. */
    recurringItems: RecurringItem[];
    /** Categories those items can move to. */
    replacements: Category[];
}

export interface CategoryArchivePlanInput {
    categoryId: string;
    memberId: string;
    categories: readonly Category[];
    /** At least this month's. */
    expenses: readonly Expense[];
    recurringItems: readonly RecurringItem[];
    /** This month's budget is locked, so it can't lose the category. */
    isMonthLocked?: boolean;
    currentMonth?: string;
}

export function planCategoryArchive({
    categoryId,
    memberId,
    categories,
    expenses,
    recurringItems,
    isMonthLocked = false,
    currentMonth = getCurrentMonth(),
}: CategoryArchivePlanInput): CategoryArchivePlan {
    const category = categories.find((c) => c.id === categoryId);
    const isSpentInThisMonth = expenses.some(
        (e) =>
            e.date.startsWith(currentMonth) &&
            (e.is_shared || e.payer_id === memberId) &&
            getExpenseCategoryForMember(e, memberId) === categoryId,
    );
    const startsThisMonth = !isSpentInThisMonth && !isMonthLocked;
    const fromMonth = startsThisMonth
        ? currentMonth
        : addMonths(currentMonth, 1);

    let problem: CategoryActionProblem | null = null;
    if (!category) problem = "category_not_found";
    else if (category.member_id && category.member_id !== memberId)
        problem = "category_not_yours";
    else if (isBufferName(category.name)) problem = "buffer_category";
    else if (getActiveArchive(category, memberId))
        problem = "category_archived";
    else if (!findMemberBuffer(categories, memberId))
        problem = "buffer_missing";

    return {
        problem,
        fromMonth,
        startsThisMonth,
        // Joint and partner items stay: the member's half falls to Buffer
        recurringItems: recurringItems.filter(
            (item) =>
                item.owner_id === memberId &&
                isSpendType(item.type) &&
                item.category_id === categoryId &&
                (!item.end_date || formatMonth(item.end_date) >= fromMonth),
        ),
        replacements: filterCategoriesForMember(categories, memberId).filter(
            (c) => c.id !== categoryId,
        ),
    };
}

export interface ArchiveShare {
    category: Category;
    /** Share of the saved plan, 0-100. */
    percent: number;
}

/**
 * The saved plan now and once the category is gone, in list order with Buffer
 * last. Archiving writes the saved plan, so edits not saved yet don't count.
 */
export function archiveShares(
    categories: readonly Category[],
    allocations: readonly {
        category_id: string;
        target_percentage: number;
    }[],
    categoryId: string,
): { before: ArchiveShare[]; after: ArchiveShare[] } {
    const saved = new Map(
        allocations.map((a) => [
            a.category_id,
            Number(a.target_percentage) * 100 || 0,
        ]),
    );
    const before = [...categories]
        .sort(
            (a, b) =>
                Number(isBufferName(a.name)) - Number(isBufferName(b.name)),
        )
        .map((category) => ({
            category,
            percent: saved.get(category.id) ?? 0,
        }));
    const freed = saved.get(categoryId) ?? 0;
    const after = before
        .filter((s) => s.category.id !== categoryId)
        .map((s) =>
            isBufferName(s.category.name)
                ? { ...s, percent: s.percent + freed }
                : s,
        );
    return { before, after };
}
