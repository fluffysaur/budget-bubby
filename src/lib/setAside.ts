/**
 * Set-aside items: the budget lines you complete (Investments, Savings,
 * Tithing) rather than stay under. Pure; amounts come from a member's budget.
 */

import type {
    CreateExpenseInput,
    MonthlyBudgetCategoryDetail,
} from "../types/finance";
import { getDaysInMonth, getTodayDateString } from "./dateUtils";
import { isSpendableCategory } from "./financialFormulas";

export interface SetAsideItem {
    categoryId: string;
    name: string;
    icon?: string;
    /** Amount to set aside this month. */
    target: number;
    /** Set aside so far: the member's share logged to the category. */
    saved: number;
    /** Still to set aside; 0 once done. */
    remaining: number;
    isDone: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The month's set-aside items for one member's budget, open ones first and
 * done ones last, each in budget order. Items with no amount are left out.
 */
export function getSetAsideItems(
    categories: readonly MonthlyBudgetCategoryDetail[],
): SetAsideItem[] {
    const items = categories
        .filter(
            (c) =>
                c.category &&
                !isSpendableCategory(c.category) &&
                round2(c.allocated_amount || 0) > 0,
        )
        .map((c): SetAsideItem => {
            const target = round2(c.allocated_amount);
            const saved = round2(c.actualSpent || 0);
            const remaining = Math.max(0, round2(target - saved));
            return {
                categoryId: c.category_id,
                name: c.category?.name || "Category",
                icon: c.category?.icon,
                target,
                saved,
                remaining,
                isDone: remaining === 0,
            };
        });
    return [
        ...items.filter((i) => !i.isDone),
        ...items.filter((i) => i.isDone),
    ];
}

/**
 * Date for an entry logged against `month`: today in the current month, the
 * last day of a past month, the first day of a future one.
 */
export function getSetAsideDate(
    month: string,
    today: string = getTodayDateString(),
): string {
    const current = today.slice(0, 7);
    if (month === current) return today;
    if (month > current) return `${month}-01`;
    const [year, monthNumber] = month.split("-").map(Number);
    return `${month}-${String(getDaysInMonth(year, monthNumber)).padStart(2, "0")}`;
}

export type SetAsidePrefill = Pick<
    CreateExpenseInput,
    "item" | "amount" | "category_id" | "payer_id" | "is_shared" | "date"
>;

/** Add Expense values that complete an open item for its owner. */
export function buildSetAsidePrefill(
    item: SetAsideItem,
    ownerId: string,
    month: string,
    today?: string,
): SetAsidePrefill {
    return {
        item: item.name,
        amount: item.remaining,
        category_id: item.categoryId,
        payer_id: ownerId,
        is_shared: false,
        date: getSetAsideDate(month, today),
    };
}
