/**
 * Shared draft state and builders for expense entry (ExpenseFormModal & the Sort Spend sheet).
 */

import { z } from "zod";
import { buildExpenseFxFields } from "./currencyConverter";
import { readJson } from "./schemas/storage";
import { getCurrentSingaporeTime, getTodayDateString } from "./dateUtils";
import type {
    CreateExpenseInput,
    Expense,
    UpdateExpenseInput,
} from "../types/finance";

export type FundingSource = "budget" | "goal";

export interface ExpenseFormDraft {
    amount: number;
    currencyCode: string;
    customExchangeRate?: number;
    item: string;
    categoryId: string;
    partnerCategoryId?: string;
    /** "Always use for …" under My Category, once switched by hand. */
    alwaysUse?: boolean;
    categoryManuallySelected: boolean;
    isGoalSpend: boolean;
    selectedGoalId: string;
    /** The recurring item this spend pays for. Never with isGoalSpend. */
    recurringItemId?: string;
    payerId: string;
    isShared: boolean;
    splitRatio: number;
    date: string;
    time: string;
    remarks: string;
    tags: string[];
}

const GLOBAL_RECENT_TAGS_STORAGE_KEY = "budget_bubby_recent_tags_global_v2";

/** Strip any leading `#`s and surrounding whitespace from a single expense tag. */
export function normalizeExpenseTag(raw: string): string {
    return raw.trim().replace(/^#+/, "").trim();
}

/** Normalize and case-insensitively deduplicate an expense tag list (stored without `#`). */
export function normalizeExpenseTags(
    tags: readonly string[] | null | undefined,
): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of tags ?? []) {
        const tag = normalizeExpenseTag(raw);
        if (!tag) continue;
        const key = tag.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(tag);
    }
    return out;
}

export function getStoredRecentTags(): string[] {
    if (typeof window === "undefined" || !window.localStorage) return [];
    return readJson(GLOBAL_RECENT_TAGS_STORAGE_KEY, z.array(z.string()), []);
}

export function storeRecentTags(newTags: string[]): void {
    if (
        typeof window === "undefined" ||
        !window.localStorage ||
        !newTags.length
    ) {
        return;
    }
    try {
        const existing = getStoredRecentTags();
        const combined = [
            ...newTags.map(normalizeExpenseTag).filter(Boolean),
            ...existing.map(normalizeExpenseTag).filter(Boolean),
        ];
        const unique: string[] = [];
        for (const t of combined) {
            if (!unique.some((u) => u.toLowerCase() === t.toLowerCase())) {
                unique.push(t);
            }
        }
        window.localStorage.setItem(
            GLOBAL_RECENT_TAGS_STORAGE_KEY,
            JSON.stringify(unique.slice(0, 10)),
        );
    } catch {
        // Ignore localStorage failures
    }
}

/**
 * An edit without My Category, unless it was changed here. The other member
 * may have sorted their half since this screen loaded, and sending what it
 * showed would undo that.
 */
export function withoutUntouchedPartnerCategory(
    updates: UpdateExpenseInput,
    opened: Pick<Expense, "partner_category_id">,
): UpdateExpenseInput {
    const { partner_category_id, ...rest } = updates;
    const isTouched =
        partner_category_id !== undefined &&
        (partner_category_id || null) !== (opened.partner_category_id || null);
    return isTouched ? updates : rest;
}

export function buildExpenseInputFromDraft(
    draft: ExpenseFormDraft,
    householdId?: string,
): CreateExpenseInput {
    return {
        ...(householdId ? { household_id: householdId } : {}),
        payer_id: draft.payerId,
        category_id: draft.isGoalSpend ? null : draft.categoryId || null,
        partner_category_id:
            draft.isGoalSpend || !draft.isShared
                ? null
                : draft.partnerCategoryId || null,
        date: draft.date || getTodayDateString(),
        time: draft.time || getCurrentSingaporeTime(),
        item: draft.item.trim(),
        ...buildExpenseFxFields(
            draft.amount,
            draft.currencyCode,
            draft.customExchangeRate,
        ),
        remarks: draft.remarks.trim() ? draft.remarks.trim() : null,
        is_shared: draft.isShared,
        split_ratio: draft.isShared ? draft.splitRatio : 0.0,
        goal_id: draft.isGoalSpend ? draft.selectedGoalId || null : null,
        tags: (() => {
            const normalized = normalizeExpenseTags(draft.tags);
            return normalized.length > 0 ? normalized : undefined;
        })(),
    };
}
