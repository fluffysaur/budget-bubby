/**
 * Set-aside items: the budget lines you complete (Investments, Savings,
 * Tithing) rather than stay under. Pure; amounts come from a member's budget.
 */

import type {
    CreateExpenseInput,
    MonthlyBudgetCategoryDetail,
    MonthlyBudgetDetail,
} from "../types/finance";
import { clampDueDay, getDaysInMonth, getTodayDateString } from "./dateUtils";
import { isSpendableCategory } from "./financialFormulas";

export interface SetAsideItem {
    categoryId: string;
    name: string;
    icon?: string;
    /** The category's own colour, for its sticker. */
    color?: string;
    /** Amount to set aside this month. */
    target: number;
    /** Set aside so far: the member's share logged to the category. */
    saved: number;
    /** Still to set aside; 0 once done. */
    remaining: number;
    isDone: boolean;
}

/** One person's set-aside items. */
export interface SetAsideGroup {
    ownerId: string;
    items: SetAsideItem[];
}

/** Day of the month a member is paid, until they set their own. */
export const DEFAULT_PAYDAY_DAY = 15;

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
                color: c.category?.color,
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
 * A budget's items by owner: one group for a member's budget, one per member
 * for a Combined one. People with nothing to set aside are left out.
 */
export function getSetAsideGroups(
    detail: MonthlyBudgetDetail,
): SetAsideGroup[] {
    const owners = detail.memberCategories ?? [
        { ownerId: detail.budget.owner_id, categories: detail.categories },
    ];
    return owners
        .map(({ ownerId, categories }) => ({
            ownerId,
            items: getSetAsideItems(categories),
        }))
        .filter((g) => g.items.length > 0);
}

/**
 * Groups Home shows on `today` ('YYYY-MM-DD'): from the owner's payday until
 * all their items are done, in the current month only. `paydays` holds the
 * members whose payday is known; the rest stay hidden.
 */
export function getHomeSetAsideGroups(
    detail: MonthlyBudgetDetail,
    paydays: ReadonlyMap<string, number>,
    today: string,
): SetAsideGroup[] {
    if (detail.budget.month !== today.slice(0, 7)) return [];
    const [year, month, day] = today.split("-").map(Number);
    return getSetAsideGroups(detail).filter(({ ownerId, items }) => {
        const payday = paydays.get(ownerId);
        return (
            payday !== undefined &&
            day >= clampDueDay(payday, year, month) &&
            items.some((i) => !i.isDone)
        );
    });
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
