/**
 * Sorting your half of a shared spend the other member paid (#514): which
 * spends ask, where your half can go, and what a remembered choice fills in.
 *
 * One rule decides for the cards and every count: `findHalvesToSort`.
 */

import type {
    Category,
    Expense,
    HouseholdMember,
    InboxSummary,
    SharedCategoryRule,
} from "../../types/finance";
import { findMemberBuffer, resolveMemberCategory } from "../categoryArchives";
import { getMemberExpenseShare } from "../financialFormulas";

/**
 * Whether Sort counts include these halves. Off until Sort has their card:
 * a count must never include something that can't be sorted.
 */
export const HALVES_IN_SORT: boolean = false;

/** Why a half can't be sorted or remembered, as the database reports it. */
export const HALF_ACTION_MESSAGES = {
    not_own_member: "You can only sort your own half.",
    expense_not_found: "This spend no longer exists.",
    no_half_to_sort: "This spend no longer has a half to sort.",
    category_not_found: "This category no longer exists.",
    category_not_yours: "Pick one of your own categories.",
} as const;

export type HalfActionProblem = keyof typeof HALF_ACTION_MESSAGES;

export class HalfActionError extends Error {
    constructor(readonly problem: HalfActionProblem) {
        super(HALF_ACTION_MESSAGES[problem]);
        this.name = "HalfActionError";
    }
}

/** The spend is gone or no longer shared, so there is nothing left to sort. */
export function isHalfGone(err: unknown): boolean {
    return (
        err instanceof HalfActionError &&
        (err.problem === "expense_not_found" ||
            err.problem === "no_half_to_sort")
    );
}

/** False while the live DB lacks the migration: nothing to show or set. */
export function supportsYourHalf(
    member: HouseholdMember | null | undefined,
): member is HouseholdMember & { shared_sort_since: string } {
    return Boolean(member?.shared_sort_since);
}

const monthOf = (expense: Pick<Expense, "date">) => expense.date.slice(0, 7);

/** True when the category is in the member's budget that month. */
export function hasCategory(
    categoryId: string | null | undefined,
    memberId: string,
    month: string,
    categories: readonly Category[],
): boolean {
    return (
        categories.some((c) => c.id === categoryId) &&
        resolveMemberCategory(categoryId, memberId, month, categories) ===
            categoryId
    );
}

/** Categories the member is without in at least one month. */
export function categoriesToAskAbout(
    categories: readonly Category[],
    memberId: string,
): string[] {
    return categories
        .filter(
            (c) =>
                (c.member_id && c.member_id !== memberId) ||
                c.archives?.some((a) => a.member_id === memberId),
        )
        .map((c) => c.id);
}

/** A shared spend the other member paid, so this member has a half of it. */
function hasHalf(
    expense: Pick<Expense, "is_shared" | "payer_id" | "goal_id">,
    memberId: string,
): boolean {
    return (
        expense.is_shared && !expense.goal_id && expense.payer_id !== memberId
    );
}

/** The spends that need this member to pick a category, newest first. */
export function findHalvesToSort(
    expenses: readonly Expense[],
    categories: readonly Category[],
    member: HouseholdMember | null | undefined,
): Expense[] {
    if (!supportsYourHalf(member)) return [];
    const since = Date.parse(member.shared_sort_since);
    return expenses
        .filter(
            (e) =>
                hasHalf(e, member.id) &&
                !e.partner_category_id &&
                // Unknown to this device yet: wait for the categories
                categories.some((c) => c.id === e.category_id) &&
                !hasCategory(e.category_id, member.id, monthOf(e), categories) &&
                Date.parse(e.created_at ?? "") >= since,
        )
        .sort(
            (a, b) =>
                b.date.localeCompare(a.date) ||
                (b.time ?? "").localeCompare(a.time ?? "") ||
                (b.created_at ?? "").localeCompare(a.created_at ?? ""),
        );
}

export interface HalfChoices {
    /** The member's categories in the spend's month, without Buffer. */
    categories: Category[];
    /** For "Keep in Buffer". Null when they have none: leave the button out. */
    buffer: Category | null;
}

/** Where the member's half of a spend can go. */
export function getHalfChoices(
    expense: Pick<Expense, "date">,
    memberId: string,
    categories: readonly Category[],
): HalfChoices {
    const buffer = findMemberBuffer(categories, memberId) ?? null;
    return {
        categories: categories.filter(
            (c) =>
                c.id !== buffer?.id &&
                hasCategory(c.id, memberId, monthOf(expense), categories),
        ),
        buffer,
    };
}

/** The Sort summary with the halves added: their count and the member's share. */
export function addHalvesToSummary(
    summary: InboxSummary,
    halves: readonly Expense[],
    memberId: string,
): InboxSummary {
    if (halves.length === 0) return summary;
    const total = halves.reduce(
        (sum, e) => sum + getMemberExpenseShare(e, memberId, memberId),
        summary.pendingTotalSgd,
    );
    // ISO times in different formats, so compare them as times
    const oldest = [summary.oldestCapturedAt, ...halves.map((e) => e.created_at)]
        .filter((t): t is string => Boolean(t))
        .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
    return {
        available: true,
        pendingCount: summary.pendingCount + halves.length,
        pendingTotalSgd: Math.round(total * 100) / 100,
        oldestCapturedAt: oldest ?? null,
    };
}

/**
 * My Category as it is stored when a spend is added or edited. Mirrors the
 * database trigger `set_partner_category`, for the demo.
 *
 * `actorId` is the signed-in member, null when unknown.
 */
export function resolvePartnerCategory(
    next: Expense,
    previous: Expense | null,
    actorId: string | null,
    rules: readonly SharedCategoryRule[],
    categories: readonly Category[],
): Pick<Expense, "partner_category_id" | "partner_category_origin"> {
    if (!next.is_shared || next.goal_id) return { partner_category_id: null };

    const chosen = (categoryId: string | null) => ({
        partner_category_id: categoryId,
        ...(categoryId && actorId && actorId !== next.payer_id
            ? { partner_category_origin: "member" as const }
            : {}),
    });
    const isNewCategory =
        (next.category_id ?? null) !== (previous?.category_id ?? null);
    const isNewPayer = next.payer_id !== previous?.payer_id;
    const before = previous?.partner_category_id ?? null;
    const origin = previous?.partner_category_origin ?? null;

    let after = next.partner_category_id ?? null;
    // The payer's screen can be older than the other member's choice
    if (origin && !isNewPayer && actorId === next.payer_id) after = before;

    let result: ReturnType<typeof resolvePartnerCategory>;
    if (after !== before) {
        result = chosen(after);
    } else if (origin && (isNewPayer || (origin === "rule" && isNewCategory))) {
        // Whoever chose it pays now, or the rule was for another category
        result = { partner_category_id: null };
    } else {
        result = {
            partner_category_id: after,
            ...(origin ? { partner_category_origin: origin } : {}),
        };
    }

    const mayFill =
        isNewCategory ||
        isNewPayer ||
        !previous?.is_shared ||
        Boolean(previous.goal_id);
    if (result.partner_category_id || !mayFill) return result;
    const month = monthOf(next);
    const rule = rules.find(
        (r) =>
            r.source_category_id === next.category_id &&
            r.member_id !== next.payer_id &&
            !hasCategory(r.source_category_id, r.member_id, month, categories) &&
            hasCategory(r.category_id, r.member_id, month, categories),
    );
    return rule
        ? {
              partner_category_id: rule.category_id,
              partner_category_origin: "rule",
          }
        : result;
}
