import type { Expense, ExpenseFilter, Perspective } from "../types/finance";
import { normalizeExpenseTag } from "./expenseFormDraft";

/**
 * Whether an expense belongs in the current perspective:
 * - Combined (`household`): all expenses
 * - Single member: expenses paid by that member plus all shared expenses
 *   (regardless of which partner paid); empty until `activeMemberId` resolves.
 */
export function isExpenseVisibleForPerspective(
    expense: Pick<Expense, "payer_id" | "is_shared">,
    perspective: Perspective,
    activeMemberId?: string | null,
): boolean {
    if (perspective === "household") return true;
    if (!activeMemberId) return false;
    return Boolean(expense.is_shared) || expense.payer_id === activeMemberId;
}

/**
 * The category ids an expense filter selects, or `[]` for "all categories".
 * Accepts the legacy single `categoryId` (older persisted state or callers)
 * and maps it to `[categoryId]`.
 */
export function getFilterCategoryIds(filter?: ExpenseFilter): string[] {
    if (!filter) return [];
    if (filter.categoryIds && filter.categoryIds.length > 0) {
        return filter.categoryIds;
    }
    return filter.categoryId ? [filter.categoryId] : [];
}

/**
 * Normalized tags selected by an expense filter, or `[]` for "all tags".
 * Accepts the legacy single `tag` and maps it to `[tag]`.
 */
export function getFilterTags(filter?: ExpenseFilter): string[] {
    if (!filter) return [];
    const raw =
        filter.tags && filter.tags.length > 0
            ? filter.tags
            : filter.tag
              ? [filter.tag]
              : [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of raw) {
        const clean = normalizeExpenseTag(item);
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(clean);
    }
    return result;
}

/**
 * Effective inclusive `startMonth` and `endMonth` ('YYYY-MM') for a filter.
 * Falls back to legacy `month` when range bounds are unset.
 */
export function getFilterMonthRange(filter?: ExpenseFilter): {
    startMonth?: string;
    endMonth?: string;
} {
    if (!filter) return {};
    if (filter.startMonth !== undefined || filter.endMonth !== undefined) {
        return {
            startMonth: filter.startMonth || undefined,
            endMonth: filter.endMonth || undefined,
        };
    }
    if (filter.month) {
        return { startMonth: filter.month, endMonth: filter.month };
    }
    return {};
}
