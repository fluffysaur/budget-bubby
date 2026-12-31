/**
 * Maths for a member's saved budget plan (base allocations), shared by the
 * full editor and the tap-a-row allocation sheet.
 * Fractions are 0-1 of the member's take-home pool. Buffer is always the
 * remainder, so changing one category moves only that category and Buffer.
 */

import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    RecurringItem,
} from "../types/finance";
import {
    calculateCPFAndNetPay,
    calculateDisposableBudget,
    calculateMemberRecurringDeductions,
    isBufferCategory,
} from "./financialFormulas";
import { isValidUuid } from "./uuid";

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Matches the stored numeric(9, 8). */
const round8 = (n: number) => Math.round(n * 1e8) / 1e8;

/** Take-home left for categories in `month`, after recurring tax and insurance. */
export function getPlanPool(
    profile: BaseBudgetProfile,
    recurringItems: RecurringItem[],
    month: string,
): { pool: number; taxes: number; insurance: number } {
    const { taxesMonthly, insuranceMonthly } =
        calculateMemberRecurringDeductions(
            recurringItems,
            profile.owner_id,
            month,
        );
    const { takeHomePay } = calculateCPFAndNetPay(
        Math.max(0, profile.gross_salary),
        profile.cpf_employee_rate,
    );
    return {
        pool: calculateDisposableBudget(
            takeHomePay,
            taxesMonthly,
            insuranceMonthly,
        ),
        taxes: taxesMonthly,
        insurance: insuranceMonthly,
    };
}

export interface AllocationPlan {
    pool: number;
    /** Every category the member can budget for, including ones at 0. */
    fractions: Record<string, number>;
    /** Null when the member has no Buffer: single amounts can't be balanced. */
    bufferId: string | null;
}

export function getAllocationPlan(
    pool: number,
    categories: Category[],
    allocations: BaseProfileAllocation[],
): AllocationPlan {
    const stored = new Map(
        allocations.map((a) => [a.category_id, Number(a.target_percentage)]),
    );
    return {
        pool,
        fractions: Object.fromEntries(
            categories.map((c) => [c.id, stored.get(c.id) || 0]),
        ),
        bufferId: categories.find((c) => isBufferCategory(c))?.id ?? null,
    };
}

export interface AllocationChange {
    fractions: Record<string, number>;
    /** The category's amount after the change. */
    amount: number;
    /** Buffer after the change, never below 0. */
    buffer: number;
    /** Buffer's share after the change, 0-1. */
    bufferFraction: number;
    /** The most this category can take before Buffer is empty. */
    max: number;
    /** `max` as a share, 0-1. */
    maxFraction: number;
    /** Over `max`: must not be saved. */
    exceeds: boolean;
}

/** What the plan holds outside this category and Buffer. */
function getRoom(
    { pool, fractions, bufferId }: AllocationPlan,
    categoryId: string,
): { max: number; maxFraction: number } {
    const others = Object.entries(fractions).reduce(
        (sum, [id, f]) =>
            id === categoryId || id === bufferId ? sum : sum + f,
        0,
    );
    return {
        max: Math.max(
            0,
            // The epsilon stops 799.9999999 flooring to 799.99
            Math.floor(pool * (1 - others) * 100 + 1e-6) / 100,
        ),
        maxFraction: Math.max(0, round8(1 - others)),
    };
}

function applyFraction(
    plan: AllocationPlan,
    categoryId: string,
    fraction: number,
): Omit<AllocationChange, "exceeds"> {
    const { pool, fractions, bufferId } = plan;
    const room = getRoom(plan, categoryId);
    const bufferFraction = Math.max(0, round8(room.maxFraction - fraction));
    return {
        fractions: {
            ...fractions,
            [categoryId]: fraction,
            ...(bufferId ? { [bufferId]: bufferFraction } : {}),
        },
        amount: round2(pool * fraction),
        buffer: round2(pool * bufferFraction),
        bufferFraction,
        ...room,
    };
}

/** Sets one category to a dollar amount and lets Buffer take the difference. */
export function changeAllocation(
    plan: AllocationPlan,
    categoryId: string,
    amount: number,
): AllocationChange {
    const safeAmount = Math.max(0, amount || 0);
    const change = applyFraction(
        plan,
        categoryId,
        plan.pool > 0 ? round8(safeAmount / plan.pool) : 0,
    );
    return {
        ...change,
        amount: round2(safeAmount),
        exceeds: safeAmount > change.max,
    };
}

/** Same, for a share in percent (0-100), kept exact rather than to the cent. */
export function changeShare(
    plan: AllocationPlan,
    categoryId: string,
    percent: number,
): AllocationChange {
    const fraction = round8(Math.max(0, percent || 0) / 100);
    const change = applyFraction(plan, categoryId, fraction);
    return { ...change, exceeds: fraction > change.maxFraction };
}

/** Rows to save: one per category, reusing stored ids. */
export function buildPlanAllocations(
    profileId: string,
    categories: Category[],
    existing: BaseProfileAllocation[],
    getFraction: (categoryId: string) => number,
): BaseProfileAllocation[] {
    return categories.map((cat) => {
        const stored = existing.find((a) => a.category_id === cat.id);
        let id: string;
        if (stored?.id && isValidUuid(stored.id)) {
            id = stored.id;
        } else if (typeof crypto !== "undefined" && crypto.randomUUID) {
            id = crypto.randomUUID();
        } else {
            id = stored ? stored.id : `alloc-${profileId}-${cat.id}`;
        }
        return {
            id,
            profile_id: profileId,
            category_id: cat.id,
            target_percentage: getFraction(cat.id),
        };
    });
}
