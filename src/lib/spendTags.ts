/**
 * Spend tag aggregation: totals, counts, category split and recency per tag.
 */

import type { Category, Expense } from "../types/finance";
import { normalizeExpenseTag } from "./expenseFormDraft";
import {
    getExpenseCategoryForMember,
    getMemberExpenseShare,
} from "./financialFormulas";

export interface TagCategoryShare {
    id: string;
    name: string;
    color: string;
    amount: number;
}

export interface TagAggregate {
    tag: string;
    totalAmount: number;
    transactionCount: number;
    /** Latest expense date (YYYY-MM-DD) carrying this tag. */
    lastUsed: string;
    categories: TagCategoryShare[];
}

const FALLBACK_CATEGORY_COLOR = "var(--text-faint)";

/** The member's share in a personal view, else the full amount. */
const amountFor = (expense: Expense, memberId?: string | null) =>
    getMemberExpenseShare(
        expense,
        memberId ?? undefined,
        memberId ?? "household",
    );

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Splits spend into category slices, largest first, that add up to the total.
 * Past `maxSlices`, the smallest fold into "Other", which also takes spend
 * with no known category. In a personal view pass `memberId` so a shared
 * expense counts that member's share, under that member's category.
 */
export function splitSpendByCategory(
    expenses: Expense[],
    categories: Category[] = [],
    memberId?: string | null,
    maxSlices = 4,
): TagCategoryShare[] {
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const totals = new Map<string, number>();
    let otherAmount = 0;

    for (const exp of expenses) {
        const id = getExpenseCategoryForMember(exp, memberId, categories);
        const amount = amountFor(exp, memberId);
        if (id && categoryMap.has(id)) {
            totals.set(id, (totals.get(id) ?? 0) + amount);
        } else {
            otherAmount += amount;
        }
    }

    const known = Array.from(totals, ([id, amount]) => {
        const cat = categoryMap.get(id)!;
        return {
            id,
            name: cat.name,
            color: cat.color ?? FALLBACK_CATEGORY_COLOR,
            amount: round2(amount),
        };
    })
        .filter((slice) => slice.amount > 0)
        .sort((a, b) => b.amount - a.amount);

    const sliceCount = known.length + (otherAmount > 0 ? 1 : 0);
    const shown =
        sliceCount > maxSlices ? known.slice(0, maxSlices - 1) : known;
    for (const slice of known.slice(shown.length)) {
        otherAmount += slice.amount;
    }
    if (otherAmount <= 0) return shown;

    return [
        ...shown,
        {
            id: "other-spend",
            name: "Other",
            color: FALLBACK_CATEGORY_COLOR,
            amount: round2(otherAmount),
        },
    ];
}

/** Case-insensitive tag equality after normalisation. */
export function isSameTag(a: string | undefined, b: string | undefined) {
    if (!a || !b) return false;
    return (
        normalizeExpenseTag(a).toLowerCase() ===
        normalizeExpenseTag(b).toLowerCase()
    );
}

/**
 * Aggregates expenses by tag, most recently used first
 * (ties broken by larger total, then name). In a personal view pass
 * `memberId` to count that member's share, under their category.
 */
export function aggregateSpendTags(
    expenses: Expense[],
    categories: Category[] = [],
    memberId?: string | null,
): TagAggregate[] {
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const tagMap = new Map<
        string,
        {
            tag: string;
            total: number;
            count: number;
            lastUsed: string;
            cats: Map<string, number>;
        }
    >();

    for (const exp of expenses) {
        if (!exp.tags || exp.tags.length === 0) continue;
        const amount = amountFor(exp, memberId);
        const categoryId = getExpenseCategoryForMember(
            exp,
            memberId,
            categories,
        );
        for (const rawTag of exp.tags) {
            const clean = normalizeExpenseTag(rawTag);
            if (!clean) continue;
            const key = clean.toLowerCase();
            let entry = tagMap.get(key);
            if (!entry) {
                entry = {
                    tag: clean,
                    total: 0,
                    count: 0,
                    lastUsed: "",
                    cats: new Map(),
                };
                tagMap.set(key, entry);
            }
            entry.total += amount;
            entry.count += 1;
            if (exp.date > entry.lastUsed) entry.lastUsed = exp.date;
            if (categoryId) {
                entry.cats.set(
                    categoryId,
                    (entry.cats.get(categoryId) ?? 0) + amount,
                );
            }
        }
    }

    const result: TagAggregate[] = [];
    for (const entry of tagMap.values()) {
        const cats: TagCategoryShare[] = [];
        for (const [id, amount] of entry.cats) {
            const cat = categoryMap.get(id);
            cats.push({
                id,
                name: cat?.name ?? "Other",
                color: cat?.color ?? FALLBACK_CATEGORY_COLOR,
                amount: round2(amount),
            });
        }
        cats.sort((a, b) => b.amount - a.amount);
        result.push({
            tag: entry.tag,
            totalAmount: round2(entry.total),
            transactionCount: entry.count,
            lastUsed: entry.lastUsed,
            categories: cats,
        });
    }

    result.sort(
        (a, b) =>
            b.lastUsed.localeCompare(a.lastUsed) ||
            b.totalAmount - a.totalAmount ||
            a.tag.localeCompare(b.tag),
    );
    return result;
}
