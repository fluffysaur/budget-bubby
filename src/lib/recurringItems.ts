/**
 * Recurring item helpers shared by the finance services and the Recurring UI.
 *
 * - Insurance and tax reduce take-home pay (see calculateMemberRecurringDeductions).
 * - Subscription, bill and other items count as spending toward their own
 *   budget category (or "Uncategorized" when no category is set).
 */

import {
    FileText,
    Package,
    Repeat,
    Shield,
    Zap,
    type LucideIcon,
} from "lucide-react";
import type {
    Category,
    RecurringFrequency,
    RecurringItem,
    RecurringItemType,
    RecurringPastCategory,
    SavingsGoal,
} from "../types/finance";
import { otherCategoryMember, resolveMemberCategory } from "./categoryArchives";
import { addMonths, formatMonth, getNextDueDate } from "./dateUtils";
import type { BadgeVariant } from "../components/ui/Badge";

export const RECURRING_TYPE_ICONS: Record<RecurringItemType, LucideIcon> = {
    insurance: Shield,
    tax: FileText,
    subscription: Repeat,
    bill: Zap,
    other: Package,
};

export const RECURRING_TYPE_BADGE_VARIANTS: Record<
    RecurringItemType,
    BadgeVariant
> = {
    insurance: "lilac",
    tax: "coral",
    subscription: "mint",
    bill: "butter",
    other: "slate",
};

export const RECURRING_ITEM_TYPES: readonly RecurringItemType[] = [
    "insurance",
    "tax",
    "subscription",
    "bill",
    "other",
] as const;

export const RECURRING_TYPE_LABELS: Record<RecurringItemType, string> = {
    insurance: "Insurance",
    tax: "Tax",
    subscription: "Subscription",
    bill: "Bill",
    other: "Other",
};

export const RECURRING_TYPE_SHORT_LABELS: Record<RecurringItemType, string> = {
    insurance: "Insur.",
    tax: "Tax",
    subscription: "Sub",
    bill: "Bill",
    other: "Other",
};

/** Insurance and tax are payroll-style deductions that reduce take-home pay. */
export function isDeductionType(type: RecurringItemType): boolean {
    return type === "insurance" || type === "tax";
}

/** Subscription, bill and other items are spending tracked against a budget category. */
export function isSpendType(type: RecurringItemType): boolean {
    return !isDeductionType(type);
}

/**
 * Normalizes a due day for storage: an integer 1-31, required (default 1)
 * for monthly items and optional (null) for annual items.
 */
export function resolveDueDay(
    frequency: RecurringFrequency,
    dueDay?: number | null,
): number | null {
    const n = Number(dueDay);
    if (dueDay !== null && dueDay !== undefined && Number.isFinite(n)) {
        return Math.min(31, Math.max(1, Math.round(n)));
    }
    return frequency === "monthly" ? 1 : null;
}

/** Returns the monthly cost of an item: full amount if monthly, amortized if annual. */
export function getRecurringMonthlyAmount(item: RecurringItem): number {
    if (item.frequency === "monthly") {
        return Number(item.amount) || 0;
    }
    if (
        item.monthly_amortized_amount !== undefined &&
        item.monthly_amortized_amount !== null
    ) {
        return Number(item.monthly_amortized_amount) || 0;
    }
    return (Number(item.amount) || 0) / 12;
}

/**
 * Computes the effective start_date ('YYYY-MM-DD') for a goal-linked recurring item.
 */
export function resolveGoalLinkedStartDate(
    goalTargetDate: string,
    offsetMonths?: number | null,
): string {
    return addMonths(goalTargetDate, offsetMonths ?? 0);
}

/** Goals by id, for items that start with a goal. */
export type GoalDates = ReadonlyMap<string, Pick<SavingsGoal, "target_date">>;

/**
 * Resolves the effective start_date for a recurring item, dynamically deriving
 * it from the linked goal's target_date when `goal_id` is present in `goalsById`.
 */
export function resolveRecurringStartDate(
    item: Pick<RecurringItem, "start_date" | "goal_id" | "goal_offset_months">,
    goalsById?: ReadonlyMap<string, Pick<SavingsGoal, "target_date">>,
): string | null {
    if (item.goal_id && goalsById) {
        const goal = goalsById.get(item.goal_id);
        if (goal?.target_date) {
            return resolveGoalLinkedStartDate(
                goal.target_date,
                item.goal_offset_months,
            );
        }
    }
    return item.start_date ?? null;
}

/**
 * True if the item is active in the given 'YYYY-MM' month, based on its
 * optional start_date (or linked goal's target_date) and end_date.
 */
export function isRecurringItemActiveInMonth(
    item: RecurringItem,
    month: string,
    goalsById?: ReadonlyMap<string, Pick<SavingsGoal, "target_date">>,
): boolean {
    const target = formatMonth(month);
    const startDate = resolveRecurringStartDate(item, goalsById);
    if (startDate && formatMonth(startDate) > target) {
        return false;
    }
    if (item.end_date && formatMonth(item.end_date) < target) {
        return false;
    }
    return true;
}

/** True if the item is shared jointly across the household rather than owned by a single member. */
export function isJointRecurringItem(item: RecurringItem): boolean {
    return !item.owner_id || item.owner_id === "joint";
}

/** True if the item belongs to the member (or is joint). No member = all items. */
export function isRecurringItemOwnedBy(
    item: RecurringItem,
    ownerId?: string | null,
): boolean {
    if (!ownerId || ownerId === "household") return true;
    return item.owner_id === ownerId || isJointRecurringItem(item);
}

/**
 * Returns the effective monthly share of an item for a given perspective/owner:
 * - In household perspective (`!ownerId || ownerId === "household"`): 100% of the monthly amount.
 * - In a single member's perspective (`ownerId` is a member ID):
 *   - 100% if `item.owner_id === ownerId`
 *   - 50% if `item.owner_id === "joint"` (or unset), so that each partner bears half
 *     of joint recurring items and summing both members in `combineMonthlyBudgets`
 *     counts joint items exactly once (100%) instead of twice (200%).
 *   - 0 if owned by the other member.
 */
export function getRecurringMonthlyShare(
    item: RecurringItem,
    ownerId?: string | null,
): number {
    if (!isRecurringItemOwnedBy(item, ownerId)) return 0;
    const fullAmount = getRecurringMonthlyAmount(item);
    if (ownerId && ownerId !== "household" && isJointRecurringItem(item)) {
        return Math.round(fullAmount * 0.5 * 100) / 100;
    }
    return fullAmount;
}

/**
 * True when a linked spend pays this monthly item's due date in `month`. The
 * real amount then counts instead of the planned one.
 */
export function isRecurringItemPaidInMonth(
    item: RecurringItem,
    month: string,
): boolean {
    return (item.payments ?? []).some(
        (p) => (p.due_on ?? p.date).slice(0, 7) === month,
    );
}

/** The category the item counts under in `month`, which may be a past one. */
export function getRecurringItemCategoryId(
    item: Pick<RecurringItem, "category_id" | "past_categories">,
    month: string,
): string | null {
    let past: RecurringPastCategory | null = null;
    for (const p of item.past_categories ?? []) {
        if (p.before_month <= month) continue;
        if (!past || p.before_month < past.before_month) past = p;
    }
    return (past ? past.category_id : item.category_id) ?? null;
}

/**
 * The item's past categories once it moves to a new one from `fromMonth`.
 * Months already covered by an earlier change keep what they have.
 */
export function pastCategoriesAfterChange(
    item: Pick<RecurringItem, "category_id" | "past_categories">,
    nextCategoryId: string | null,
    fromMonth: string,
): RecurringPastCategory[] {
    const past = item.past_categories ?? [];
    const current = item.category_id ?? null;
    if (
        current === nextCategoryId ||
        past.some((p) => p.before_month >= fromMonth)
    ) {
        return past;
    }
    return [...past, { category_id: current, before_month: fromMonth }];
}

export interface RecurringSpendBucket {
    total: number;
    items: RecurringItem[];
}

export interface RecurringCategorySpend {
    /** Spend per category_id for items whose category is in `knownCategoryIds` (or any, if omitted). */
    byCategory: Record<string, RecurringSpendBucket>;
    /** Items with no category (or a category outside `knownCategoryIds`). */
    uncategorized: RecurringSpendBucket;
    total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The item's amount by category for whoever is in view. Given `categories`, a
 * member who doesn't have the item's category counts their part in Buffer; in
 * the Combined view a joint item is then split between both.
 */
function recurringCategoryShares(
    item: RecurringItem,
    month: string,
    ownerId: string | null | undefined,
    categories: readonly Category[] | undefined,
): { categoryId: string | null; amount: number }[] {
    const categoryId = getRecurringItemCategoryId(item, month);
    const amount = getRecurringMonthlyShare(item, ownerId);
    if (!categories || !categoryId) return [{ categoryId, amount }];
    const categoryFor = (memberId: string) =>
        resolveMemberCategory(categoryId, memberId, month, categories) ?? null;

    if (ownerId && ownerId !== "household") {
        return [{ categoryId: categoryFor(ownerId), amount }];
    }
    if (!isJointRecurringItem(item)) {
        return [{ categoryId: categoryFor(item.owner_id), amount }];
    }
    const firstId = otherCategoryMember(categories, "");
    const first = categoryFor(firstId);
    const second = categoryFor(otherCategoryMember(categories, firstId));
    if (first === second) return [{ categoryId: first, amount }];
    const half = round2(amount / 2);
    return [
        { categoryId: first, amount: half },
        { categoryId: second, amount: round2(amount - half) },
    ];
}

/**
 * Groups a member's active subscription/bill/other items by spend category
 * for one month, skipping items paid from CPF OA (not cash spend). Monthly items count in full (or 50% for joint items in a
 * single-member view); annual items count their amortized monthly share.
 * A monthly item paid by a linked spend is skipped, as that spend counts.
 * Pass `categories` to count archived and other people's ones in Buffer.
 */
export function calculateRecurringCategorySpend(
    items: RecurringItem[] = [],
    month: string,
    options: {
        ownerId?: string | null;
        knownCategoryIds?: Iterable<string>;
        categories?: readonly Category[];
    } = {},
): RecurringCategorySpend {
    const known = options.knownCategoryIds
        ? new Set(options.knownCategoryIds)
        : null;
    const byCategory: Record<string, RecurringSpendBucket> = {};
    const uncategorized: RecurringSpendBucket = { total: 0, items: [] };
    let total = 0;

    for (const item of items || []) {
        if (!isSpendType(item.type)) continue;
        // CPF OA-paid items (e.g. a mortgage) are not cash spend
        if (item.paid_from_cpf_oa) continue;
        if (!isRecurringItemOwnedBy(item, options.ownerId)) continue;
        if (!isRecurringItemActiveInMonth(item, month)) continue;
        if (
            item.frequency === "monthly" &&
            isRecurringItemPaidInMonth(item, month)
        ) {
            continue;
        }

        for (const { categoryId, amount } of recurringCategoryShares(
            item,
            month,
            options.ownerId,
            options.categories,
        )) {
            total += amount;
            const bucket =
                categoryId && (!known || known.has(categoryId))
                    ? (byCategory[categoryId] ??= { total: 0, items: [] })
                    : uncategorized;
            bucket.total = round2(bucket.total + amount);
            bucket.items.push(item);
        }
    }

    return { byCategory, uncategorized, total: round2(total) };
}

/**
 * Picks the household's default spend category for new subscription/bill/other
 * items: the first category whose name contains "lifestyle".
 */
export function findDefaultRecurringCategoryId(
    categories: { id: string; name: string }[] = [],
): string | null {
    const match = categories.find((c) =>
        c.name.toLowerCase().includes("lifestyle"),
    );
    return match?.id ?? null;
}

export type RecurringItemStatus = "active" | "upcoming" | "ended";

/**
 * Where an item sits relative to `month` ('YYYY-MM'): not started yet,
 * active, or past its end date.
 */
export function getRecurringItemStatus(
    item: RecurringItem,
    month: string,
    goalsById?: ReadonlyMap<string, Pick<SavingsGoal, "target_date">>,
): RecurringItemStatus {
    const target = formatMonth(month);
    if (item.end_date && formatMonth(item.end_date) < target) {
        return "ended";
    }
    const startDate = resolveRecurringStartDate(item, goalsById);
    if (startDate && formatMonth(startDate) > target) {
        return "upcoming";
    }
    return "active";
}

export interface RecurringMonthOutlay {
    month: number; // 1 - 12
    total: number;
    annualItems: RecurringItem[];
    monthlyItems: RecurringItem[];
}

/**
 * Cash due in each month of `year`, counting an item only in months where
 * it is active (start/end dates, or the linked goal's start when `goalsById`
 * is given). Monthly items count every active month; annual items count in
 * their payment month.
 */
export function buildYearOutlay(
    items: RecurringItem[],
    year: number,
    goalsById?: ReadonlyMap<string, Pick<SavingsGoal, "target_date">>,
): RecurringMonthOutlay[] {
    return Array.from({ length: 12 }, (_, idx) => {
        const month = idx + 1;
        const monthKey = `${year}-${String(month).padStart(2, "0")}`;
        const annualItems: RecurringItem[] = [];
        const monthlyItems: RecurringItem[] = [];
        let total = 0;

        for (const item of items) {
            if (!isRecurringItemActiveInMonth(item, monthKey, goalsById))
                continue;
            if (item.frequency === "monthly") {
                monthlyItems.push(item);
                total += Number(item.amount) || 0;
            } else if (item.payment_month === month) {
                annualItems.push(item);
                total += Number(item.amount) || 0;
            }
        }

        annualItems.sort((a, b) => b.amount - a.amount);
        monthlyItems.sort((a, b) => b.amount - a.amount);
        return { month, total: round2(total), annualItems, monthlyItems };
    });
}

export interface NextRenewal {
    item: RecurringItem;
    date: Date;
}

/**
 * The soonest upcoming annual renewal on or after `today`, skipping
 * renewals that fall before an item's start date or after its end date.
 */
export function findNextRenewal(
    items: RecurringItem[],
    today: Date,
): NextRenewal | null {
    let best: NextRenewal | null = null;

    for (const item of items) {
        if (item.frequency !== "annually" || !item.payment_month) continue;

        // Check this year's renewal onwards, plus the first year after a future start
        const startYear = item.start_date
            ? Number(formatMonth(item.start_date).slice(0, 4))
            : today.getFullYear();
        const firstYear = Math.max(today.getFullYear(), startYear);
        for (const year of [firstYear, firstYear + 1]) {
            const date = getNextDueDate(item, new Date(year, 0, 1));
            if (!date || date < startOfDay(today)) continue;
            if (!isRecurringItemActiveInMonth(item, formatMonth(date)))
                continue;
            if (!best || date < best.date) best = { item, date };
            break;
        }
    }

    return best;
}

function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
