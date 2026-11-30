import type { ExpenseFilter } from "../types/finance";
import { normalizeExpenseTag } from "./expenseFormDraft";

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
