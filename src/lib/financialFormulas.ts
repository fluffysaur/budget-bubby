/**
 * Mathematical Calculation & Business Logic Engines for Budget Bubby.
 * Covers:
 * 1. Singapore CPF (20%) & Net Take-Home Pay
 * 2. Disposable Budget Allocation Pool
 * 3. Category Target Allocations
 * 4. Couple Shared Expense Settlement ("Who Owes Whom")
 * 5. Savings Goal Pacing Indicator
 */

import { BONUS_SPLIT_BUCKETS, DEFAULT_BONUS_SPLIT } from "./bonusFormulas";
import type {
    Account,
    AccountSnapshot,
    BonusAllocationResult,
    Category,
    CreditCardStatement,
    Expense,
    HouseholdMember,
    ExpenseTrendsSummary,
    MonthlyBalancePoint,
    MonthlyExpenseTrendPoint,
    Perspective,
    RecurringItem,
    CPFAndNetPayResult,
    CategoryAllocationTarget,
    CategoryAllocation,
    SettlementSummary,
    GoalStatus,
    MonthlySurplusPoint,
    CumulativeSurplusSummary,
    CategoryLimitAlert,
    MonthlyBudgetCategoryDetail,
    SpendablePacingResult,
    BaseBudgetProfile,
    BaseProfileAllocation,
    MonthlyBudgetDetail,
    MonthlyBudgetHistoryRow,
} from "../types/finance";
import {
    addMonths,
    getTodayDateString,
    getCurrentMonth,
    formatShortMonth,
    toSingaporeMonth,
} from "./dateUtils";
import { formatSGD } from "./currency";
import { isValidUuid } from "./uuid";
import { getSettlementMembers } from "./members";
import {
    calculateRecurringCategorySpend,
    getRecurringMonthlyShare,
    isRecurringItemActiveInMonth,
    isRecurringItemOwnedBy,
} from "./recurringItems";
import { plannedPaymentCheck, withoutPlannedPayments } from "./recurringLinks";
import {
    allocationsForMonth,
    getActiveArchive,
    isBufferName,
    isCategoryArchived,
    otherCategoryMember,
    resolveMemberCategory,
} from "./categoryArchives";

/**
 * 1. Calculates Singapore CPF deduction (default 20% employee rate) and net take-home pay.
 * Formula:
 *   CPF Deduction = round(Gross Salary * CPF Rate)
 *   Take-Home Pay = Gross Salary - CPF Deduction + Bonus
 */
export function calculateCPFAndNetPay(
    grossSalary: number,
    cpfRate: number = 0.2,
    bonus: number = 0,
): CPFAndNetPayResult {
    if (grossSalary <= 0) {
        return {
            cpfDeduction: 0,
            takeHomePay: Math.round(bonus * 100) / 100,
        };
    }

    const cpfDeduction = Math.round(grossSalary * cpfRate * 100) / 100;
    const takeHomePay =
        Math.round((grossSalary - cpfDeduction + bonus) * 100) / 100;

    return {
        cpfDeduction,
        takeHomePay,
    };
}

/**
 * 2. Calculates after-deductions disposable budget pool.
 * Formula:
 *   Disposable = Take-Home Pay - (Taxes Monthly + Insurance Monthly)
 */
export function calculateDisposableBudget(
    takeHomePay: number,
    taxesMonthly: number = 0,
    insuranceMonthly: number = 0,
): number {
    const result = takeHomePay - taxesMonthly - insuranceMonthly;
    return Math.round(result * 100) / 100;
}

/**
 * 3. Allocates the disposable budget across budget categories according to target percentages.
 * Formula:
 *   Budget(C_i) = round(After Deductions * TargetPercentage(C_i))
 */
export function calculateCategoryAllocations(
    afterDeductions: number,
    targets: CategoryAllocationTarget[],
): CategoryAllocation[] {
    if (!targets || targets.length === 0) {
        return [];
    }

    return targets.map((target) => ({
        categoryId: target.categoryId,
        allocatedAmount:
            Math.round(afterDeductions * target.percentage * 100) / 100,
    }));
}

/**
 * 5. Calculates couple shared expense settlement ("Who owes whom").
 * Only considers unsettled (`settled: false`) expenses where `is_shared: true`.
 * Default split ratio is 50/50 (0.50), or uses custom split_ratio.
 */
export function calculateSharedExpenseSettlement(
    expenses: Expense[],
    member1Id: string,
    member2Id: string,
    member1Name?: string,
    member2Name?: string,
): SettlementSummary {
    let member2OwesMember1 = 0;
    let member1OwesMember2 = 0;

    const relevantExpenses = expenses.filter(
        (e) =>
            e.is_shared &&
            !e.settled &&
            (e.payer_id === member1Id || e.payer_id === member2Id),
    );

    for (const exp of relevantExpenses) {
        const partnerRatio = exp.split_ratio ?? 0.5;
        const partnerShare = Math.round(exp.amount * partnerRatio * 100) / 100;

        if (exp.payer_id === member1Id) {
            member2OwesMember1 += partnerShare;
        } else if (exp.payer_id === member2Id) {
            member1OwesMember2 += partnerShare;
        }
    }

    member2OwesMember1 = Math.round(member2OwesMember1 * 100) / 100;
    member1OwesMember2 = Math.round(member1OwesMember2 * 100) / 100;

    const netDiff =
        Math.round((member2OwesMember1 - member1OwesMember2) * 100) / 100;

    const m1Display = member1Name || "Member 1";
    const m2Display = member2Name || "Member 2";
    const expenseIds = relevantExpenses.map((e) => e.id);

    if (netDiff > 0) {
        // member2 owes member1
        return {
            netBalance: netDiff,
            debtorId: member2Id,
            creditorId: member1Id,
            debtorName: m2Display,
            creditorName: m1Display,
            settlementText: `${m2Display} owes ${m1Display} ${formatSGD(netDiff)}`,
            member1OwesMember2,
            member2OwesMember1,
            expenseIds,
        };
    } else if (netDiff < 0) {
        // member1 owes member2
        const absNet = Math.abs(netDiff);
        return {
            netBalance: absNet,
            debtorId: member1Id,
            creditorId: member2Id,
            debtorName: m1Display,
            creditorName: m2Display,
            settlementText: `${m1Display} owes ${m2Display} ${formatSGD(absNet)}`,
            member1OwesMember2,
            member2OwesMember1,
            expenseIds,
        };
    } else {
        // Zero balance
        return {
            netBalance: 0,
            debtorId: null,
            creditorId: null,
            debtorName: undefined,
            creditorName: undefined,
            settlementText: "All settled up",
            member1OwesMember2,
            member2OwesMember1,
            expenseIds,
        };
    }
}

/** Settlement for a household with fewer than two members. */
export const EMPTY_SETTLEMENT: SettlementSummary = {
    netBalance: 0,
    debtorId: null,
    creditorId: null,
    settlementText: "All settled up",
    member1OwesMember2: 0,
    member2OwesMember1: 0,
};

/**
 * Shared-expense settlement between the household's two settling members,
 * passed to the calculation by explicit id.
 */
export function calculateHouseholdSettlement(
    expenses: Expense[],
    members: readonly HouseholdMember[],
): SettlementSummary {
    const pair = getSettlementMembers(members);
    if (!pair) return { ...EMPTY_SETTLEMENT };
    const [first, second] = pair;
    return calculateSharedExpenseSettlement(
        expenses,
        first.id,
        second.id,
        first.display_name,
        second.display_name,
    );
}

/**
 * Goal progress is computed by the Roadmap (src/lib/roadmap), so the stored
 * status only records whether a goal is Done. Legacy pacing values read as
 * active.
 */
export function normalizeGoalStatus<T extends { status: GoalStatus }>(
    goal: T,
): T {
    return {
        ...goal,
        status: goal.status === "achieved" ? "achieved" : "on_track",
    };
}

const looksLikeUuid = (value: string): boolean => isValidUuid(value);

/** Name fragments that mark a category as a set-aside allocation when no explicit group is stored. */
const ALLOCATION_NAME_HINTS = ["invest", "saving", "tith", "allowance"];

/**
 * 7. Determines whether a category belongs to day-to-day Spendable Budget
 * ('Food', 'Lifestyle', 'Transport', 'Buffer') vs. Wealth/Fixed Allocations
 * ('Investments', 'Savings', 'Tithing').
 */
export function isSpendableCategory(
    categoryOrName?: Category | string | null,
): boolean {
    if (!categoryOrName) return true;
    if (typeof categoryOrName === "object") {
        if (categoryOrName.group) {
            return categoryOrName.group === "spendable";
        }
        return isSpendableCategory(categoryOrName.name);
    }

    // A bare UUID carries no name information; treat it as spendable.
    if (looksLikeUuid(categoryOrName)) return true;

    const clean = categoryOrName.toLowerCase().trim();
    return !ALLOCATION_NAME_HINTS.some((hint) => clean.includes(hint));
}

/**
 * Returns categories `memberId` can use: household-shared categories
 * (`!c.member_id`) plus that member's personal categories (`c.member_id === memberId`),
 * without the ones they archived. `keepId` stays listed even if archived, for
 * editing what already uses it.
 * When `memberId` is omitted/empty, returns all categories (household view).
 */
export function filterCategoriesForMember(
    categories: readonly Category[],
    memberId?: string | null,
    keepId?: string | null,
): Category[] {
    if (!memberId) return [...categories];
    return categories.filter(
        (c) =>
            (!c.member_id || c.member_id === memberId) &&
            (c.id === keepId || !getActiveArchive(c, memberId)),
    );
}

/**
 * Resolves the effective category ID of an expense for `memberId`.
 * For shared expenses where `memberId` is the non-paying partner, returns
 * `partner_category_id ?? category_id`; otherwise returns `category_id`.
 *
 * Pass `categories` for where it counts: a category the member doesn't have in
 * the expense's month gives their Buffer (see `resolveMemberCategory`). Leave
 * it out to show the category the spend was filed under.
 */
export function getExpenseCategoryForMember(
    expense: Pick<
        Expense,
        "is_shared" | "payer_id" | "category_id" | "partner_category_id"
    > & { date?: string },
    memberId?: string | null,
    categories?: readonly Category[],
): string | null | undefined {
    const isPayer = memberId === expense.payer_id;
    const filedUnder =
        expense.is_shared && memberId && !isPayer
            ? (expense.partner_category_id ?? expense.category_id)
            : expense.category_id;
    if (!categories || !memberId || !expense.date) return filedUnder;
    if (!expense.is_shared && !isPayer) return filedUnder;
    return resolveMemberCategory(
        filedUnder,
        memberId,
        expense.date.slice(0, 7),
        categories,
    );
}

/**
 * A member's spend that falls to Buffer when they have none. It counts towards
 * their totals without a category.
 */
export function sumSpendWithoutBuffer(
    expenses: readonly Expense[],
    memberId: string,
    categories: readonly Category[],
): number {
    const total = expenses
        .filter(
            (e) =>
                !e.goal_id &&
                getExpenseCategoryForMember(e, memberId) &&
                !getExpenseCategoryForMember(e, memberId, categories),
        )
        .reduce((sum, e) => sum + getMemberExpenseShare(e, memberId, memberId), 0);
    return Math.round(total * 100) / 100;
}

/**
 * What an expense adds to each category, for whoever is in view. The Combined
 * view splits a shared expense when it counts under different categories for
 * the two, so it adds up to both personal views.
 */
export function getExpenseCategoryShares(
    expense: Expense,
    categories: readonly Category[],
    memberId?: string,
    perspective: Perspective = "household",
): { categoryId: string | null | undefined; amount: number }[] {
    const amount = getMemberExpenseShare(expense, memberId, perspective);
    const categoryFor = (id: string) =>
        getExpenseCategoryForMember(expense, id, categories);
    if (isMemberPerspective(perspective, memberId)) {
        return [{ categoryId: categoryFor(memberId), amount }];
    }
    const payerCategoryId = categoryFor(expense.payer_id);
    if (!expense.is_shared) return [{ categoryId: payerCategoryId, amount }];
    const partnerId = otherCategoryMember(categories, expense.payer_id);
    // Without a known partner, any id but the payer's reads as one
    const partnerCategoryId = categoryFor(partnerId || "partner");
    if (partnerCategoryId === payerCategoryId) {
        return [{ categoryId: payerCategoryId, amount }];
    }
    const partnerAmount =
        Math.round(amount * (expense.split_ratio ?? 0.5) * 100) / 100;
    return [
        {
            categoryId: payerCategoryId,
            amount: Math.round((amount - partnerAmount) * 100) / 100,
        },
        { categoryId: partnerCategoryId, amount: partnerAmount },
    ];
}

/** Name of a category or a bare name string; empty for null/UUID-only input. */
function categoryNameOf(categoryOrName?: Category | string | null): string {
    if (!categoryOrName) return "";
    const name =
        typeof categoryOrName === "object"
            ? categoryOrName.name
            : categoryOrName;
    if (!name || looksLikeUuid(name)) return "";
    return name.toLowerCase().trim();
}

/** Buffer is the dynamic remainder cushion; recognised by name, no migration needed. */
export function isBufferCategory(
    categoryOrName?: Category | string | null,
): boolean {
    return isBufferName(categoryNameOf(categoryOrName));
}

/** Savings is the budgeted savings target; recognised by name, no migration needed. */
export function isSavingsCategory(
    categoryOrName?: Category | string | null,
): boolean {
    return categoryNameOf(categoryOrName).includes("saving");
}

/**
 * Categories the app may pick by itself (guesses and form defaults):
 * everything except Savings, which only a person may choose.
 */
export function isGuessableCategory(
    categoryOrName?: Category | string | null,
): boolean {
    return !isSavingsCategory(categoryOrName);
}

/** Buffer percentage = 100 - sum(other allocations), never below zero. */
export function computeBufferRemainder(otherPercentages: number[]): number {
    const sum = otherPercentages.reduce((acc, n) => acc + (n || 0), 0);
    return Math.max(0, Math.round((100 - sum) * 10000) / 10000);
}

/**
 * Savings = the budgeted base plus whatever spendable (incl. Buffer) money
 * was left unspent. Excess is negative when spending beats the cap.
 */
export function computeSavingsBreakdown(input: {
    baseSavings: number;
    spendableAllocated: number;
    spendableSpent: number;
}): { base: number; excess: number; total: number } {
    const base = Math.round(input.baseSavings * 100) / 100;
    const excess =
        Math.round((input.spendableAllocated - input.spendableSpent) * 100) /
        100;
    return { base, excess, total: Math.round((base + excess) * 100) / 100 };
}

export type CategoryCoverageStatus =
    "normal" | "covered" | "partially_covered" | "uncovered";

export interface CategoryOverageItem {
    categoryId: string;
    categoryName: string;
    allocated: number;
    actual: number;
    overage: number;
    absorbed: number;
    uncovered: number;
    status: CategoryCoverageStatus;
}

export interface BufferCushionBreakdownItem {
    categoryId: string;
    categoryName: string;
    absorbedAmount: number;
}

export interface BufferAbsorptionResult {
    hasBuffer: boolean;
    bufferCategoryId?: string;
    bufferAllocated: number;
    bufferDirectSpent: number;
    bufferAvailableBeforeAbsorption: number;
    totalOverages: number;
    totalAbsorbed: number;
    totalUncovered: number;
    bufferRemaining: number;
    isDepleted: boolean;
    categoryBreakdown: Record<string, CategoryOverageItem>;
    cushionBreakdown: BufferCushionBreakdownItem[];
}

/**
 * Dynamically absorbs spendable category overspending into the Buffer category
 * during monthly budget presentation, without mutating underlying profile allocations.
 */
export function computeBufferAbsorption<
    T extends {
        category?: Category | null;
        category_id?: string;
        allocated_amount?: number;
        actualSpent?: number;
    },
>(categories: T[] = []): BufferAbsorptionResult {
    const bufferCat = categories.find((c) =>
        isBufferCategory(c.category ?? c.category_id),
    );

    const hasBuffer = !!bufferCat;
    const bufferCategoryId = bufferCat
        ? bufferCat.category_id || bufferCat.category?.id
        : undefined;
    const bufferAllocated = bufferCat
        ? Math.round((bufferCat.allocated_amount || 0) * 100) / 100
        : 0;
    const bufferDirectSpent = bufferCat
        ? Math.round((bufferCat.actualSpent || 0) * 100) / 100
        : 0;
    const bufferAvailableBeforeAbsorption = Math.max(
        0,
        Math.round((bufferAllocated - bufferDirectSpent) * 100) / 100,
    );

    // Filter spendable categories excluding Buffer
    const nonBufferSpendables = categories.filter(
        (c) =>
            c !== bufferCat && isSpendableCategory(c.category ?? c.category_id),
    );

    const items = nonBufferSpendables.map((c) => {
        const catId = c.category_id || c.category?.id || "";
        const catName = c.category?.name || "Category";
        const allocated = Math.round((c.allocated_amount || 0) * 100) / 100;
        const actual = Math.round((c.actualSpent || 0) * 100) / 100;
        const overage = Math.max(
            0,
            Math.round((actual - allocated) * 100) / 100,
        );
        return {
            categoryId: catId,
            categoryName: catName,
            allocated,
            actual,
            overage,
        };
    });

    const totalOverages =
        Math.round(items.reduce((sum, item) => sum + item.overage, 0) * 100) /
        100;

    const totalAbsorbed = Math.min(
        bufferAvailableBeforeAbsorption,
        totalOverages,
    );
    const totalUncovered =
        Math.round((totalOverages - totalAbsorbed) * 100) / 100;

    const overspentItems = items.filter((item) => item.overage > 0);
    const categoryBreakdown: Record<string, CategoryOverageItem> = {};
    const cushionBreakdown: BufferCushionBreakdownItem[] = [];

    let runningAbsorbed = 0;

    items.forEach((item) => {
        if (item.overage <= 0) {
            categoryBreakdown[item.categoryId] = {
                ...item,
                absorbed: 0,
                uncovered: 0,
                status: "normal",
            };
            return;
        }

        let absorbed = 0;
        if (totalOverages <= bufferAvailableBeforeAbsorption) {
            absorbed = item.overage;
        } else if (bufferAvailableBeforeAbsorption > 0) {
            const isLastOverspent =
                overspentItems.length > 0 &&
                overspentItems[overspentItems.length - 1].categoryId ===
                    item.categoryId;

            if (isLastOverspent) {
                absorbed =
                    Math.round((totalAbsorbed - runningAbsorbed) * 100) / 100;
            } else {
                absorbed =
                    Math.round(
                        totalAbsorbed * (item.overage / totalOverages) * 100,
                    ) / 100;
                runningAbsorbed += absorbed;
            }
        }

        const uncovered = Math.round((item.overage - absorbed) * 100) / 100;

        const status: CategoryCoverageStatus =
            uncovered <= 0
                ? "covered"
                : absorbed > 0
                  ? "partially_covered"
                  : "uncovered";

        categoryBreakdown[item.categoryId] = {
            ...item,
            absorbed,
            uncovered,
            status,
        };

        if (absorbed > 0) {
            cushionBreakdown.push({
                categoryId: item.categoryId,
                categoryName: item.categoryName,
                absorbedAmount: absorbed,
            });
        }
    });

    let bufferRemaining = 0;
    let isDepleted = false;

    if (hasBuffer) {
        if (bufferDirectSpent > bufferAllocated) {
            bufferRemaining =
                Math.round((bufferAllocated - bufferDirectSpent) * 100) / 100;
            isDepleted = true;
        } else {
            bufferRemaining = Math.max(
                0,
                Math.round(
                    (bufferAvailableBeforeAbsorption - totalAbsorbed) * 100,
                ) / 100,
            );
            isDepleted =
                bufferRemaining === 0 &&
                (totalAbsorbed > 0 || bufferDirectSpent >= bufferAllocated);
        }
    }

    return {
        hasBuffer,
        bufferCategoryId,
        bufferAllocated,
        bufferDirectSpent,
        bufferAvailableBeforeAbsorption,
        totalOverages,
        totalAbsorbed,
        totalUncovered,
        bufferRemaining,
        isDepleted,
        categoryBreakdown,
        cushionBreakdown,
    };
}

export type SpendableCategoryStatus =
    CategoryCoverageStatus | "buffer" | "buffer_depleted";

export interface SpendableCategoryView {
    categoryId: string;
    isBuffer: boolean;
    /** Allocated minus spent; for Buffer, what is left after covering overspends. */
    remaining: number;
    /** Meter fill; for Buffer, direct spend plus what it covered. */
    meterValue: number;
    absorbed: number;
    uncovered: number;
    status: SpendableCategoryStatus;
}

export interface SpendableCategoryViews {
    absorption: BufferAbsorptionResult;
    /** Keyed by category id; spendable categories only. */
    views: Record<string, SpendableCategoryView>;
}

/**
 * Per-category display figures after Buffer absorption, shared by the
 * Budget page and Home so both show the same numbers.
 */
export function computeSpendableCategoryViews<
    T extends {
        category?: Category | null;
        category_id?: string;
        allocated_amount?: number;
        actualSpent?: number;
        remaining?: number;
    },
>(categories: T[] = []): SpendableCategoryViews {
    const absorption = computeBufferAbsorption(categories);
    const views: Record<string, SpendableCategoryView> = {};

    categories.forEach((c) => {
        const ref = c.category ?? c.category_id;
        if (!isSpendableCategory(ref)) return;
        const categoryId = c.category_id || c.category?.id || "";
        const allocated = c.allocated_amount || 0;
        const actual = c.actualSpent || 0;
        const isBuffer =
            absorption.hasBuffer && categoryId === absorption.bufferCategoryId;

        if (isBuffer) {
            views[categoryId] = {
                categoryId,
                isBuffer,
                remaining: absorption.bufferRemaining,
                meterValue: actual + absorption.totalAbsorbed,
                absorbed: absorption.totalAbsorbed,
                uncovered: 0,
                status: absorption.isDepleted ? "buffer_depleted" : "buffer",
            };
            return;
        }

        const coverage = absorption.categoryBreakdown[categoryId];
        views[categoryId] = {
            categoryId,
            isBuffer,
            remaining:
                c.remaining !== undefined ? c.remaining : allocated - actual,
            meterValue: actual,
            absorbed: coverage?.absorbed ?? 0,
            uncovered: coverage?.uncovered ?? 0,
            status: coverage?.status ?? "normal",
        };
    });

    return { absorption, views };
}

/**
 * 8. Computes a member's effective share of an expense based on perspective and 50/50 split.
 * - In 'household' perspective: returns full expense amount.
 * - In personal perspective:
 *   - Personal expense (!is_shared): 100% if payer_id === memberId, else 0.
 *   - Shared expense (is_shared): (1 - split_ratio) if payer_id === memberId, else split_ratio.
 */
/**
 * True when the view is scoped to one member. The app passes the member's id as
 * the perspective (the `Perspective` type is "household" or any member id), so
 * scope on "not household" rather than on a literal "personal".
 */
export function isMemberPerspective(
    perspective: Perspective | undefined,
    memberId: string | undefined,
): memberId is string {
    return !!memberId && perspective !== "household";
}

export function getMemberExpenseShare(
    expense: Expense,
    memberId?: string,
    perspective: Perspective = "household",
): number {
    if (perspective === "household" || !memberId) {
        return Math.round(Number(expense.amount) * 100) / 100;
    }

    const amount = Number(expense.amount) || 0;
    const partnerRatio = expense.split_ratio ?? 0.5;

    if (!expense.is_shared) {
        return expense.payer_id === memberId
            ? Math.round(amount * 100) / 100
            : 0;
    }

    if (expense.payer_id === memberId) {
        return Math.round(amount * (1 - partnerRatio) * 100) / 100;
    }

    // Partner paid a shared household expense -> this member's share is partnerRatio (default 50%)
    return Math.round(amount * partnerRatio * 100) / 100;
}

/**
 * The part of an expense's share that is spending. Set-aside categories count
 * as nothing; when partners file a shared expense under different categories,
 * the household view counts each part by its own category. Goal-funded expenses
 * come out of savings, so they count as nothing too (see `summarizeGoalSpend`).
 */
export function getMemberSpendShare(
    expense: Expense,
    categories: readonly Category[],
    memberId?: string,
    perspective: Perspective = "household",
): number {
    if (expense.goal_id) return 0;
    const isSetAside = (categoryId?: string | null) => {
        const category = categories.find((c) => c.id === categoryId);
        return Boolean(category) && !isSpendableCategory(category);
    };
    const spend = getExpenseCategoryShares(
        expense,
        categories,
        memberId,
        perspective,
    ).reduce((sum, s) => (isSetAside(s.categoryId) ? sum : sum + s.amount), 0);
    return Math.round(spend * 100) / 100;
}

export interface GoalSpendSummary {
    total: number;
    /** Largest first. */
    byGoal: { goalId: string; amount: number }[];
}

/** Goal-funded spend in `expenses`, in the member's share when one is in view. */
export function summarizeGoalSpend(
    expenses: readonly Expense[],
    memberId?: string,
    perspective: Perspective = "household",
): GoalSpendSummary {
    const amounts = new Map<string, number>();
    let total = 0;
    for (const expense of expenses) {
        if (!expense.goal_id) continue;
        const share = getMemberExpenseShare(expense, memberId, perspective);
        if (share <= 0) continue;
        total += share;
        amounts.set(
            expense.goal_id,
            (amounts.get(expense.goal_id) ?? 0) + share,
        );
    }
    return {
        total: Math.round(total * 100) / 100,
        byGoal: Array.from(amounts, ([goalId, amount]) => ({
            goalId,
            amount: Math.round(amount * 100) / 100,
        })).sort((a, b) => b.amount - a.amount),
    };
}

/**
 * Whether a credit-card statement was still owed at the end of `month` ('YYYY-MM', SGT).
 */
export function isStatementOwedAt(
    stmt: CreditCardStatement,
    month: string,
): boolean {
    const amount = Number(stmt.statement_amount) || 0;
    if (amount <= 0) return false;
    if (stmt.month > month) return false;
    if (!stmt.is_paid) return true;
    const paidMonth = stmt.paid_at
        ? toSingaporeMonth(stmt.paid_at)
        : stmt.due_date.slice(0, 7);
    return paidMonth > month;
}

/**
 * Total unpaid credit-card statement balance owed at the end of `month` ('YYYY-MM', SGT).
 */
export function calculateCardDebt(
    statements: CreditCardStatement[],
    month: string,
): number {
    let sum = 0;
    for (const stmt of statements) {
        if (isStatementOwedAt(stmt, month)) {
            sum += Number(stmt.statement_amount) || 0;
        }
    }
    return Math.round(sum * 100) / 100;
}

/**
 * Filters credit-card statements for the active perspective.
 * Combined keeps all statements; personal views keep only statements on cards
 * owned by `activeMemberId` (including inactive cards; dropping unresolved owners).
 */
export function filterStatementsForPerspective(
    statements: CreditCardStatement[],
    perspective: Perspective,
    activeMemberId?: string,
): CreditCardStatement[] {
    if (perspective === "household") return statements;
    if (!activeMemberId) return [];
    return statements.filter((stmt) => {
        const card = stmt.card;
        if (!card) return false;
        return !card.owner_id || card.owner_id === activeMemberId;
    });
}

/**
 * 9. Calculates the end-of-month balance & Net Worth series from real AccountSnapshots.
 * Nothing is invented:
 * - The series starts at the month of the earliest snapshot (or `monthsCount` months back, if later).
 * - An account counts from the month of its first snapshot onwards, at its latest
 *   snapshot on or before that month's end. Accounts added later step in when added.
 * - The current month uses live account balances, so it matches the Net Worth card.
 * - At each month-end, unpaid credit-card statements owed at that month are subtracted.
 */
export function calculateMonthlyBalanceTrends(
    accounts: Account[],
    snapshots: AccountSnapshot[],
    monthsCount: number = 6,
    referenceMonth?: string,
    statements: CreditCardStatement[] = [],
): MonthlyBalancePoint[] {
    const currentM = referenceMonth || getCurrentMonth();

    const snapsByAccount = new Map<string, AccountSnapshot[]>();
    for (const snap of snapshots) {
        const list = snapsByAccount.get(snap.account_id) ?? [];
        list.push(snap);
        snapsByAccount.set(snap.account_id, list);
    }
    for (const list of snapsByAccount.values()) {
        list.sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
    }

    const accountIds = new Set(accounts.map((a) => a.id));
    const snapshotMonths = snapshots
        .filter((s) => accountIds.has(s.account_id))
        .map((s) => s.snapshot_date.slice(0, 7));
    const firstMonth =
        snapshotMonths.length > 0 ? snapshotMonths.sort()[0] : currentM;

    const windowStart = addMonths(currentM, -(monthsCount - 1));
    const startMonth = firstMonth > windowStart ? firstMonth : windowStart;

    const months: string[] = [];
    for (let m = startMonth; m <= currentM; m = addMonths(m, 1)) {
        months.push(m);
    }

    const round2 = (n: number) => Math.round(n * 100) / 100;
    const points: MonthlyBalancePoint[] = [];

    for (const month of months) {
        const isCurrent = month === currentM;
        let cash = 0;
        let investments = 0;
        let cpf = 0;
        let other = 0;

        for (const acc of accounts) {
            let bal: number | null = null;
            if (isCurrent) {
                bal = Number(acc.balance);
            } else {
                const accSnaps = snapsByAccount.get(acc.id) ?? [];
                for (const snap of accSnaps) {
                    if (snap.snapshot_date.slice(0, 7) <= month)
                        bal = Number(snap.balance);
                    else break;
                }
            }
            if (bal === null) continue; // Not tracked yet in this month

            if (acc.type === "Cash") cash += bal;
            else if (acc.type === "Investment") investments += bal;
            else if (acc.type === "CPF") cpf += bal;
            else other += bal;
        }

        cash = round2(cash);
        investments = round2(investments);
        cpf = round2(cpf);
        other = round2(other);

        const totalAssets = round2(cash + investments + cpf + other);
        const nonCpfAssets = round2(cash + investments + other);
        const cardDebt = calculateCardDebt(statements, month);
        const netWorth = round2(totalAssets - cardDebt);
        const nonCpfNetWorth = round2(nonCpfAssets - cardDebt);

        const prevPoint = points.length > 0 ? points[points.length - 1] : null;
        const momChange = prevPoint
            ? round2(totalAssets - prevPoint.totalAssets)
            : 0;
        const momChangePct =
            prevPoint && prevPoint.totalAssets > 0
                ? Math.round(
                      ((totalAssets - prevPoint.totalAssets) /
                          prevPoint.totalAssets) *
                          1000,
                  ) / 10
                : 0;

        points.push({
            month,
            label: formatShortMonth(month),
            cash,
            investments,
            cpf,
            other,
            totalAssets,
            nonCpfAssets,
            cardDebt,
            netWorth,
            nonCpfNetWorth,
            momChange,
            momChangePct,
        });
    }

    return points;
}

export interface ExpenseTrendsBudgetOptions {
    budgetHistory?: MonthlyBudgetHistoryRow[];
    baseProfiles?: BaseBudgetProfile[];
    baseAllocations?: BaseProfileAllocation[];
    currentMonthBudget?: MonthlyBudgetDetail | null;
}

/**
 * Resolves spendable category caps for a trend month from (1) currentMonthBudget
 * when it matches the reference month, (2) saved MonthlyBudgetHistoryRow(s) for
 * that month, or (3) baseProfiles + baseAllocations as fallback.
 */
function resolveMonthSpendableAllocations(
    month: string,
    refMonth: string,
    perspective: Perspective,
    memberId: string | undefined,
    categories: Category[],
    spendableCats: Category[],
    budgetOptions?: ExpenseTrendsBudgetOptions,
): Record<string, number> | null {
    if (!budgetOptions) return null;
    const allocatedByCatId: Record<string, number> = {};
    const personal = isMemberPerspective(perspective, memberId);

    if (
        month === refMonth &&
        budgetOptions.currentMonthBudget?.categories &&
        budgetOptions.currentMonthBudget.categories.length > 0
    ) {
        for (const bc of budgetOptions.currentMonthBudget.categories) {
            allocatedByCatId[bc.category_id] =
                (allocatedByCatId[bc.category_id] || 0) +
                (bc.allocated_amount || 0);
        }
        return allocatedByCatId;
    }

    const matchingRows = (budgetOptions.budgetHistory ?? []).filter((row) => {
        if (row.budget.month !== month) return false;
        if (personal) return row.budget.owner_id === memberId;
        return true;
    });

    if (matchingRows.length > 0) {
        for (const row of matchingRows) {
            for (const bc of row.categories) {
                allocatedByCatId[bc.category_id] =
                    (allocatedByCatId[bc.category_id] || 0) +
                    (bc.allocated_amount || 0);
            }
        }
        return allocatedByCatId;
    }

    const baseProfiles = budgetOptions.baseProfiles ?? [];
    const baseAllocations = budgetOptions.baseAllocations ?? [];
    if (baseProfiles.length > 0 && baseAllocations.length > 0) {
        const activeProfiles = personal
            ? baseProfiles.filter(
                  (p) => p.owner_id === memberId || p.id === memberId,
              )
            : baseProfiles;
        const spendableIds = new Set(spendableCats.map((c) => c.id));
        for (const prof of activeProfiles) {
            const takeHome = Math.max(
                0,
                prof.gross_salary * (1 - (prof.cpf_employee_rate ?? 0.2)),
            );
            for (const alloc of allocationsForMonth(
                baseAllocations.filter((a) => a.profile_id === prof.id),
                categories,
                prof.owner_id,
                month,
            )) {
                if (!spendableIds.has(alloc.category_id)) continue;
                allocatedByCatId[alloc.category_id] =
                    (allocatedByCatId[alloc.category_id] || 0) +
                    takeHome * (alloc.target_percentage || 0);
            }
        }
        return allocatedByCatId;
    }

    return null;
}

/**
 * 10. Calculates Monthly Expense Trends, 3/6-month rolling averages, and Per-Category Monthly Averages.
 *     Averages use past months only (the current month is excluded).
 * Includes recurring subscription/bill/other spend under each item's own category.
 * When `budgetOptions` is supplied, Buffer's monthly spend & average also include
 * overages it absorbed from other spendable categories without double-counting totals.
 */
export function calculateExpenseTrends(
    expenses: Expense[],
    categories: Category[],
    recurringItems: RecurringItem[] = [],
    perspective: Perspective = "household",
    memberId?: string,
    currentMonth?: string,
    monthsCount: number = 6,
    budgetOptions?: ExpenseTrendsBudgetOptions,
): ExpenseTrendsSummary {
    const refMonth = currentMonth || getCurrentMonth();
    const months: string[] = [];
    for (let i = -(monthsCount - 1); i <= 0; i++) {
        months.push(addMonths(refMonth, i));
    }

    // Spendable categories (scoped to member in personal perspective),
    // archived ones included: past months still show them
    const viewerId = isMemberPerspective(perspective, memberId)
        ? memberId
        : undefined;
    const spendableCats = categories.filter(
        (c) =>
            isSpendableCategory(c) &&
            (!viewerId || !c.member_id || c.member_id === viewerId),
    );
    const spendableIds = new Set(spendableCats.map((c) => c.id));
    const bufferCat = spendableCats.find((c) => isBufferCategory(c));
    const recurringOwnerId =
        perspective === "household" || !memberId ? undefined : memberId;

    const bufferEffectiveByMonth: Record<string, number> = {};
    const countedExpenses = withoutPlannedPayments(expenses, recurringItems);

    const monthlySeries: MonthlyExpenseTrendPoint[] = months.map((m) => {
        const byCategory: Record<string, number> = {};
        for (const cat of spendableCats) {
            byCategory[cat.id] = 0;
        }

        // Exclude goal-funded expenses from regular monthly trends
        const monthExpenses = countedExpenses.filter(
            (e) => e.date.startsWith(m) && !e.goal_id,
        );
        const addToTrendCategory = (
            catId: string | null | undefined,
            amount: number,
        ) => {
            if (amount <= 0) return;
            const cat = categories.find((c) => c.id === catId);
            if (cat && !isSpendableCategory(cat)) return;
            const catKey =
                catId && byCategory[catId] !== undefined
                    ? catId
                    : spendableCats[0]?.id || "uncategorized";
            byCategory[catKey] =
                Math.round(((byCategory[catKey] || 0) + amount) * 100) / 100;
        };

        for (const exp of monthExpenses) {
            for (const share of getExpenseCategoryShares(
                exp,
                categories,
                memberId,
                perspective,
            )) {
                addToTrendCategory(share.categoryId, share.amount);
            }
        }

        // Add recurring subscription/bill/other spend to its own spendable category
        // (uncategorized items fall back like uncategorized expenses)
        const recurring = calculateRecurringCategorySpend(recurringItems, m, {
            ownerId: recurringOwnerId,
            knownCategoryIds: categories.map((c) => c.id),
            categories,
        });
        let recurringSpent = 0;
        const addRecurring = (catKey: string, amount: number) => {
            byCategory[catKey] =
                Math.round(((byCategory[catKey] || 0) + amount) * 100) / 100;
            recurringSpent += amount;
        };
        for (const [catId, bucket] of Object.entries(recurring.byCategory)) {
            if (spendableIds.has(catId)) addRecurring(catId, bucket.total);
        }
        if (recurring.uncategorized.total > 0) {
            addRecurring(
                spendableCats[0]?.id || "uncategorized",
                recurring.uncategorized.total,
            );
        }

        const totalSpent =
            Math.round(
                Object.values(byCategory).reduce((sum, val) => sum + val, 0) *
                    100,
            ) / 100;

        if (bufferCat && budgetOptions) {
            const allocatedByCatId = resolveMonthSpendableAllocations(
                m,
                refMonth,
                perspective,
                memberId,
                categories,
                spendableCats,
                budgetOptions,
            );
            const hasPositiveCap =
                allocatedByCatId !== null &&
                Object.values(allocatedByCatId).some((v) => v > 0);
            if (hasPositiveCap && allocatedByCatId) {
                const absorption = computeBufferAbsorption(
                    spendableCats.map((cat) => ({
                        category: cat,
                        category_id: cat.id,
                        allocated_amount: allocatedByCatId[cat.id] ?? 0,
                        actualSpent: byCategory[cat.id] ?? 0,
                    })),
                );
                bufferEffectiveByMonth[m] =
                    Math.round(
                        ((byCategory[bufferCat.id] || 0) +
                            absorption.totalAbsorbed) *
                            100,
                    ) / 100;
            } else {
                bufferEffectiveByMonth[m] = byCategory[bufferCat.id] || 0;
            }
        }

        return {
            month: m,
            label: formatShortMonth(m),
            totalSpent,
            recurringSpent: Math.round(recurringSpent * 100) / 100,
            byCategory,
        };
    });

    // Averages use past months only (never the current month), so "vs avg"
    // compares this month against a clean baseline. Empty months are skipped.
    const pastSeries = monthlySeries.slice(0, -1);
    const nonZeroSeries = pastSeries.filter((pt) => pt.totalSpent > 0);
    const denomAll = nonZeroSeries.length > 0 ? nonZeroSeries.length : 1;
    const averageMonthlyTotal =
        Math.round(
            (nonZeroSeries.reduce((s, pt) => s + pt.totalSpent, 0) / denomAll) *
                100,
        ) / 100;

    const last3 = pastSeries.slice(-3).filter((pt) => pt.totalSpent > 0);
    const rolling3MonthAvg =
        Math.round(
            (last3.reduce((s, pt) => s + pt.totalSpent, 0) /
                (last3.length || 1)) *
                100,
        ) / 100;

    const last6 = pastSeries.slice(-6).filter((pt) => pt.totalSpent > 0);
    const rolling6MonthAvg =
        Math.round(
            (last6.reduce((s, pt) => s + pt.totalSpent, 0) /
                (last6.length || 1)) *
                100,
        ) / 100;

    const currentPoint = monthlySeries[monthlySeries.length - 1];
    const currentMonthTotal = currentPoint ? currentPoint.totalSpent : 0;
    const vsAverageDelta =
        Math.round((currentMonthTotal - rolling3MonthAvg) * 100) / 100;

    // Archived with nothing spent in these months: nothing to show
    const listedCats = spendableCats.filter(
        (cat) =>
            !viewerId ||
            !isCategoryArchived(cat, viewerId, refMonth) ||
            monthlySeries.some((pt) => (pt.byCategory[cat.id] || 0) > 0),
    );
    const categoryAverages = listedCats.map((cat) => {
        const useBufferEffective =
            Boolean(bufferCat && cat.id === bufferCat.id && budgetOptions);
        const totalForCat = nonZeroSeries.reduce(
            (sum, pt) =>
                sum +
                (useBufferEffective
                    ? (bufferEffectiveByMonth[pt.month] ??
                      (pt.byCategory[cat.id] || 0))
                    : pt.byCategory[cat.id] || 0),
            0,
        );
        const avg = Math.round((totalForCat / denomAll) * 100) / 100;
        const curr = currentPoint
            ? useBufferEffective
                ? (bufferEffectiveByMonth[currentPoint.month] ??
                  (currentPoint.byCategory[cat.id] || 0))
                : currentPoint.byCategory[cat.id] || 0
            : 0;

        return {
            categoryId: cat.id,
            categoryName: cat.name,
            color: cat.color,
            averageMonthly: avg,
            currentMonth: curr,
        };
    });

    return {
        monthlySeries,
        averageMonthlyTotal,
        rolling3MonthAvg,
        rolling6MonthAvg,
        currentMonthTotal,
        vsAverageDelta,
        categoryAverages,
    };
}

export const calculateExpenseTrendsSummary = calculateExpenseTrends;

/**
 * 11. Calculates Bonus Allocation breakdown matching Notion's Bonus helper:
 * Default splits after 20% CPF:
 * - Tithing: 10%
 * - Goals: 40%
 * - Savings: 10%
 * - Investments: 20%
 * - Lifestyle: 20%
 */
export function calculateBonusAllocation(
    grossBonus: number,
    cpfRate: number = 0.2,
    customSplits?: Array<{ name: string; percentage: number; color: string }>,
): BonusAllocationResult {
    const safeGross = Math.max(0, Number(grossBonus) || 0);
    const cpfDeduction = Math.round(safeGross * cpfRate * 100) / 100;
    const afterCpf = Math.round((safeGross - cpfDeduction) * 100) / 100;

    const splits =
        customSplits ||
        BONUS_SPLIT_BUCKETS.map((bucket) => ({
            name: bucket.label,
            percentage:
                DEFAULT_BONUS_SPLIT.find((s) => s.key === bucket.key)?.pct ?? 0,
            color: bucket.color,
        }));

    return {
        grossBonus: safeGross,
        cpfDeduction,
        afterCpf,
        allocations: splits.map((s) => ({
            name: s.name,
            percentage: s.percentage,
            amount: Math.round(afterCpf * s.percentage * 100) / 100,
            color: s.color,
        })),
    };
}

/**
 * 12. Evaluates category spending limit alerts for spendable categories.
 * Returns alerts for categories at or above 80% (warning) or 100% (exceeded).
 */
export function evaluateCategoryLimitAlerts(
    categories: MonthlyBudgetCategoryDetail[] = [],
): CategoryLimitAlert[] {
    const alerts: CategoryLimitAlert[] = [];
    for (const c of categories) {
        if (!isSpendableCategory(c.category || c.category_id)) continue;
        const allocated = c.allocated_amount || 0;
        if (allocated <= 0) continue;
        const spent = c.actualSpent || 0;
        const percentage = (spent / allocated) * 100;
        const roundedPercentage = Math.round(percentage);
        if (percentage >= 100) {
            alerts.push({
                categoryId: c.category_id,
                categoryName: c.category?.name || "Category",
                color: c.category?.color || "#EF4444",
                spent,
                allocated,
                percentage: roundedPercentage,
                severity: "exceeded",
            });
        } else if (percentage >= 80) {
            alerts.push({
                categoryId: c.category_id,
                categoryName: c.category?.name || "Category",
                color: c.category?.color || "#F59E0B",
                spent,
                allocated,
                percentage: roundedPercentage,
                severity: "warning",
            });
        }
    }
    return alerts;
}

export interface SpendableMonthOptions {
    /** Raw monthly budget rows (all members) from `getMonthlyBudgetHistory`. */
    history: MonthlyBudgetHistoryRow[];
    expenses: Expense[];
    categories?: Category[];
    recurringItems?: RecurringItem[];
    memberId?: string;
    perspective?: Perspective;
}

export interface SpendableMonthResult extends MonthlySurplusPoint {
    /** The perspective has a stored budget row for the month. */
    hasBudget: boolean;
    /** At least one expense (attributed to the member in Personal view) was logged. */
    hasExpense: boolean;
}

const round2c = (n: number) => Math.round(n * 100) / 100;

/**
 * Spendable share of one expense for the perspective, split into regular and
 * goal-funded spend. Allocation categories (savings, investments, tithing) count 0.
 */
function spendableExpenseShare(
    exp: Expense,
    categories: readonly Category[],
    categoryMap: Map<string, Category>,
    memberId: string | undefined,
    perspective: Perspective,
): number {
    return getExpenseCategoryShares(
        exp,
        categories,
        memberId,
        perspective,
    ).reduce((sum, { categoryId, amount }) => {
        const cat = categoryId ? categoryMap.get(categoryId) : undefined;
        return !cat || isSpendableCategory(cat) ? sum + amount : sum;
    }, 0);
}

/**
 * Spendable cap, spend and tracked status for one month, read-only from stored
 * budget rows.
 * - Cap: spendable allocations of the perspective's rows (Combined sums the
 *   members' rows that exist; Personal uses only `memberId`'s row).
 * - Spent: spendable expenses (goal-funded tracked separately) plus each row
 *   owner's active spendable and uncategorized recurring items that month.
 * - Tracked: a budget row exists AND at least one expense was logged.
 */
export function calculateSpendableMonth(
    month: string,
    {
        history,
        expenses,
        categories = [],
        recurringItems = [],
        memberId,
        perspective = "household",
    }: SpendableMonthOptions,
): SpendableMonthResult {
    const scoped = isMemberPerspective(perspective, memberId);
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const rows = history.filter(
        (r) =>
            r.budget.month === month &&
            (!scoped || r.budget.owner_id === memberId),
    );

    let cap = 0;
    let recurringSpent = 0;
    for (const row of rows) {
        for (const c of row.categories) {
            if (isSpendableCategory(categoryMap.get(c.category_id))) {
                cap += Number(c.allocated_amount) || 0;
            }
        }
        const recurring = calculateRecurringCategorySpend(
            recurringItems,
            month,
            {
                ownerId: row.budget.owner_id,
                knownCategoryIds: row.categories.map((c) => c.category_id),
                categories,
            },
        );
        for (const [categoryId, bucket] of Object.entries(
            recurring.byCategory,
        )) {
            if (isSpendableCategory(categoryMap.get(categoryId))) {
                recurringSpent += bucket.total;
            }
        }
        recurringSpent += recurring.uncategorized.total;
    }

    const isPlanned = plannedPaymentCheck(recurringItems);
    let spent = 0;
    let goalSpent = 0;
    let hasExpense = false;
    for (const exp of expenses) {
        if (!exp.date?.startsWith(month)) continue;
        if (!scoped || getMemberExpenseShare(exp, memberId, perspective) > 0) {
            hasExpense = true;
        }
        if (isPlanned(exp)) continue;
        const share = spendableExpenseShare(
            exp,
            categories,
            categoryMap,
            memberId,
            perspective,
        );
        if (share <= 0) continue;
        if (exp.goal_id) goalSpent += share;
        else spent += share;
    }

    const roundedCap = round2c(cap);
    const roundedRecurring = round2c(recurringSpent);
    const roundedSpent = round2c(spent + recurringSpent);
    const delta = round2c(roundedCap - roundedSpent);
    return {
        month,
        cap: roundedCap,
        spent: roundedSpent,
        recurringSpent: roundedRecurring,
        goalSpent: round2c(goalSpent),
        delta,
        cumulative: delta,
        hasBudget: rows.length > 0,
        hasExpense,
    };
}

export interface CalculateSurplusOptions extends SpendableMonthOptions {
    months: string[]; // List of 'YYYY-MM'
    /** Defaults to today's month; months from here on are never banked. */
    currentMonth?: string;
}

/**
 * 13. Calculates Cumulative Spending Surplus / Deficit across months.
 * Formula:
 *   Monthly Delta = Monthly Spendable Cap - (Spendable Expenses + Spendable Recurring)
 *   Banked (cumulativeSurplus) = Sum of Deltas over completed tracked months only
 * Untracked months (no budget row or no expense) are skipped. The current month,
 * if it has a budget row, is returned separately as `inProgress`; future months
 * are ignored.
 */
export function calculateCumulativeSurplus({
    months,
    currentMonth = getCurrentMonth(),
    ...options
}: CalculateSurplusOptions): CumulativeSurplusSummary {
    let running = 0;
    const monthlyHistory: MonthlySurplusPoint[] = [];
    let inProgress: MonthlySurplusPoint | null = null;

    for (const m of [...months].sort()) {
        if (m > currentMonth) continue;
        const { hasBudget, hasExpense, ...point } = calculateSpendableMonth(
            m,
            options,
        );
        if (m === currentMonth) {
            if (hasBudget) inProgress = { ...point, cumulative: running };
            continue;
        }
        if (!hasBudget || !hasExpense) continue;
        running = round2c(running + point.delta);
        monthlyHistory.push({ ...point, cumulative: running });
    }

    return { cumulativeSurplus: running, monthlyHistory, inProgress };
}

export interface CalculateSpendablePacingOptions {
    month: string;
    todayDate?: string;
    memberId?: string;
    perspective?: Perspective;
    expenses: Expense[];
    categories?: Category[];
    /** To leave out payments already counted by their recurring item. */
    recurringItems?: RecurringItem[];
    monthlyCap?: number;
    baseProfiles?: BaseBudgetProfile[];
    baseAllocations?: BaseProfileAllocation[];
    monthlyBudget?: MonthlyBudgetDetail | null;
}

export interface DetectSurplusOptions extends Partial<
    Omit<SpendableMonthOptions, "history" | "expenses">
> {
    currentMonth?: string;
    lastMonth?: string;
    history?: MonthlyBudgetHistoryRow[];
    expenses?: Expense[];
    queriesReady?: boolean;
}

/**
 * 14. Calculates Spendable Budget Pacing for the month:
 * - Spendable Allocated (Cap)
 * - Spendable Spent (excluding goal-funded expenses, respecting 50/50 shared split)
 * - Spendable Remaining
 * - Dynamic Daily Pace (Remaining ÷ Days remaining in month)
 * - Pacing Status ('safe' | 'warning' | 'exceeded')
 */
export function calculateSpendablePacing({
    month,
    todayDate,
    memberId,
    perspective = "household",
    expenses,
    categories = [],
    recurringItems = [],
    monthlyCap,
    baseProfiles = [],
    baseAllocations = [],
    monthlyBudget,
}: CalculateSpendablePacingOptions): SpendablePacingResult {
    // Determine monthly spendable allocated
    let cap: number;
    if (monthlyCap !== undefined && monthlyCap > 0) {
        cap = monthlyCap;
    } else if (monthlyBudget?.spendableAllocated !== undefined) {
        cap = monthlyBudget.spendableAllocated;
    } else if (baseProfiles.length > 0 && baseAllocations.length > 0) {
        // Derive from base profiles & allocations
        const activeProfiles =
            perspective === "household" || !memberId
                ? baseProfiles
                : baseProfiles.filter(
                      (p) => p.owner_id === memberId || p.id === memberId,
                  );

        let totalCap = 0;
        for (const prof of activeProfiles) {
            const takeHome = Math.max(
                0,
                prof.gross_salary * (1 - (prof.cpf_employee_rate ?? 0.2)),
            );
            const profAllocs = allocationsForMonth(
                baseAllocations.filter((a) => a.profile_id === prof.id),
                categories,
                prof.owner_id,
                month,
            );
            for (const a of profAllocs) {
                const cat = categories.find((c) => c.id === a.category_id);
                if (cat && isSpendableCategory(cat)) {
                    totalCap += takeHome * (a.target_percentage || 0);
                }
            }
        }
        cap = totalCap > 0 ? totalCap : 0;
    } else {
        cap = 0;
    }

    // Calculate actual spendable spent this month
    const categoryMap = new Map<string, Category>();
    for (const cat of categories) {
        categoryMap.set(cat.id, cat);
    }

    const monthExpenses = withoutPlannedPayments(
        expenses,
        recurringItems,
    ).filter((e) => e.date && e.date.startsWith(month));
    let spent = 0;
    for (const exp of monthExpenses) {
        // Skip goal-funded expenses (they come out of accumulated savings, not monthly budget)
        if (exp.goal_id) continue;
        spent += spendableExpenseShare(
            exp,
            categories,
            categoryMap,
            memberId,
            perspective,
        );
    }

    // A budget's own spent figure also counts recurring items billed to
    // spendable categories, so prefer it to keep Home, Budget and Expenses in step
    if (monthlyBudget?.spendableSpent !== undefined) {
        spent = monthlyBudget.spendableSpent;
    }

    const spendableAllocated = Math.round(cap * 100) / 100;
    const spendableSpent = Math.round(spent * 100) / 100;
    const spendableRemaining =
        Math.round((spendableAllocated - spendableSpent) * 100) / 100;

    // Days in month calculation
    const parts = month.split("-");
    const year = parseInt(parts[0], 10) || 2026;
    const monthNum = parseInt(parts[1], 10) || 10;
    const daysInMonth = new Date(year, monthNum, 0).getDate();

    // Active / current day calculations
    const todayStr = todayDate || getTodayDateString();
    const currentMonthStr = todayStr.slice(0, 7);
    const isCurrentMonth = month === currentMonthStr;

    let dayOfMonth: number;
    let daysRemaining: number;
    let dynamicDailyPace: number;

    if (isCurrentMonth) {
        dayOfMonth = parseInt(todayStr.slice(8, 10), 10) || 1;
        daysRemaining = Math.max(1, daysInMonth - dayOfMonth + 1);
        dynamicDailyPace =
            spendableRemaining > 0
                ? Math.round((spendableRemaining / daysRemaining) * 100) / 100
                : 0;
    } else if (month < currentMonthStr) {
        // Past month
        dayOfMonth = daysInMonth;
        daysRemaining = 0;
        dynamicDailyPace = 0;
    } else {
        // Future month
        dayOfMonth = 0;
        daysRemaining = daysInMonth;
        dynamicDailyPace =
            spendableRemaining > 0
                ? Math.round((spendableRemaining / daysInMonth) * 100) / 100
                : 0;
    }

    const progressPercent =
        spendableAllocated > 0
            ? Math.round((spendableSpent / spendableAllocated) * 100)
            : 0;

    let pacingStatus: "safe" | "warning" | "exceeded" = "safe";
    if (spendableRemaining < 0) {
        pacingStatus = "exceeded";
    } else if (progressPercent >= 85) {
        pacingStatus = "warning";
    }

    return {
        spendableAllocated,
        spendableSpent,
        spendableRemaining,
        daysInMonth,
        dayOfMonth,
        daysRemaining,
        dynamicDailyPace,
        isCurrentMonth,
        pacingStatus,
        progressPercent,
    };
}

/**
 * 15. Detects unspent surplus from the preceding month to prompt month-end sweep.
 * Read-only from stored budget rows: a month that wasn't tracked (no budget
 * row or no expense) never prompts a sweep.
 */
export function detectUnspentMonthEndSurplus({
    currentMonth,
    lastMonth,
    queriesReady = true,
    history = [],
    expenses = [],
    ...options
}: DetectSurplusOptions): {
    hasUnspentSurplus: boolean;
    surplusAmount: number;
    lastMonth: string;
} {
    const activeCurrentMonth = currentMonth || getCurrentMonth();
    const targetLastMonth = lastMonth || addMonths(activeCurrentMonth, -1);
    const none = {
        hasUnspentSurplus: false,
        surplusAmount: 0,
        lastMonth: targetLastMonth,
    };
    if (!queriesReady) return none;

    const month = calculateSpendableMonth(targetLastMonth, {
        ...options,
        history,
        expenses,
    });
    if (!month.hasBudget || !month.hasExpense || month.delta <= 0) {
        return none;
    }
    return {
        hasUnspentSurplus: true,
        surplusAmount: month.delta,
        lastMonth: targetLastMonth,
    };
}

/**
 * 16. Converts a monthly dollar target into a percentage (0-100) of the disposable pool,
 * rounded to 4 decimal places so fixed dollar amounts reconstruct to the exact cent.
 */
export function dollarToPercentage(
    dollarAmount: number,
    disposablePool: number,
): number {
    if (disposablePool <= 0 || dollarAmount <= 0 || isNaN(dollarAmount)) {
        return 0;
    }
    const rawPct = (dollarAmount / disposablePool) * 100;
    return Math.min(100, Math.max(0, Math.round(rawPct * 10000) / 10000));
}

/**
 * 18. Formats a percentage value (0-100) cleanly with up to 2 decimal places,
 * without a trailing "%" (e.g., 15 -> "15", 6.963 -> "6.96"). Callers pair
 * this with their own "%" suffix.
 */
export function formatAllocationPercent(pct: number): string {
    const safe = isNaN(pct) ? 0 : Math.round(pct * 100) / 100;
    return `${Number(safe.toFixed(2))}`;
}

/**
 * 19. Computes a member's monthly amortized Taxes and Insurance deductions from active recurring items.
 * When `month` ('YYYY-MM') is provided, items outside their `[start_date, end_date]` window are excluded.
 * Joint items (`owner_id === "joint"`) are split 50/50 for a single member and counted at 100% for the household.
 */
export function calculateMemberRecurringDeductions(
    recurringItems: RecurringItem[] = [],
    memberId?: string,
    month?: string,
): { taxesMonthly: number; insuranceMonthly: number } {
    const inScope = (recurringItems || []).filter((p) => {
        if (!isRecurringItemOwnedBy(p, memberId)) return false;
        if (month && !isRecurringItemActiveInMonth(p, month)) return false;
        return true;
    });

    const taxesMonthly =
        Math.round(
            inScope
                .filter((p) => p.type === "tax")
                .reduce(
                    (sum, p) => sum + getRecurringMonthlyShare(p, memberId),
                    0,
                ) * 100,
        ) / 100;

    const insuranceMonthly =
        Math.round(
            inScope
                .filter((p) => p.type === "insurance")
                .reduce(
                    (sum, p) => sum + getRecurringMonthlyShare(p, memberId),
                    0,
                ) * 100,
        ) / 100;

    return { taxesMonthly, insuranceMonthly };
}

/**
 * 20. Auto-balances unlocked category percentages proportionally to sum to exactly 100%,
 * keeping locked categories completely unchanged.
 */
export function autoBalanceAllocations<T extends string | number = number>(
    categoryIds: string[],
    currentPercentages: Record<string, number | string>,
    lockedCategories: Record<string, boolean> = {},
    returnAsString: boolean = false,
): { updatedPercentages: Record<string, T>; error?: string } {
    const unlocked = categoryIds.filter((id) => !lockedCategories[id]);
    if (unlocked.length === 0) {
        const fallback: Record<string, string | number> = {};
        categoryIds.forEach((id) => {
            fallback[id] = returnAsString
                ? String(currentPercentages[id] ?? "0")
                : Number(currentPercentages[id]) || 0;
        });
        return {
            updatedPercentages: fallback as Record<string, T>,
            error: "All categories are locked. Please unlock at least one category to auto-balance.",
        };
    }

    const lockedSum = categoryIds
        .filter((id) => lockedCategories[id])
        .reduce(
            (sum, id) =>
                sum + (parseFloat(String(currentPercentages[id] || "0")) || 0),
            0,
        );

    const targetUnlockedSum = Math.max(
        0,
        Math.round((100 - lockedSum) * 10000) / 10000,
    );
    const currentUnlockedSum = unlocked.reduce(
        (sum, id) =>
            sum + (parseFloat(String(currentPercentages[id] || "0")) || 0),
        0,
    );

    const numMap: Record<string, number> = {};
    categoryIds.forEach((id) => {
        numMap[id] = parseFloat(String(currentPercentages[id] || "0")) || 0;
    });

    if (currentUnlockedSum <= 0) {
        const baseShare =
            Math.floor((targetUnlockedSum / unlocked.length) * 100) / 100;
        let runningSum = 0;
        unlocked.forEach((id, idx) => {
            if (idx === unlocked.length - 1) {
                numMap[id] =
                    Math.round((targetUnlockedSum - runningSum) * 100) / 100;
            } else {
                numMap[id] = baseShare;
                runningSum += baseShare;
            }
        });
    } else {
        let runningAllocated = 0;
        unlocked.forEach((id, idx) => {
            if (idx === unlocked.length - 1) {
                const finalShare =
                    Math.round((targetUnlockedSum - runningAllocated) * 100) /
                    100;
                numMap[id] = Math.max(0, finalShare);
            } else {
                const current = numMap[id] || 0;
                const propShare =
                    Math.round(
                        (current / currentUnlockedSum) *
                            targetUnlockedSum *
                            100,
                    ) / 100;
                numMap[id] = Math.max(0, propShare);
                runningAllocated += propShare;
            }
        });
    }

    const finalResult: Record<string, string | number> = {};
    categoryIds.forEach((id) => {
        finalResult[id] = returnAsString ? String(numMap[id]) : numMap[id];
    });

    return { updatedPercentages: finalResult as Record<string, T> };
}
