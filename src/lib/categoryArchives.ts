/**
 * Categories a member archived, and whose Buffer a spend falls to (#513).
 *
 * Archiving is per member and starts in a month, so every check takes both:
 * months before it starts keep the category exactly as it was.
 */

import type { Category, CategoryArchive } from "../types/finance";

/** Matches the stored numeric(9, 8). */
const round8 = (n: number) => Math.round(n * 1e8) / 1e8;

export function isBufferName(name: string): boolean {
    return name.toLowerCase().trim() === "buffer";
}

/** True when the category is out of the member's budget in `month`. */
export function isCategoryArchived(
    category: Category,
    memberId: string,
    month: string,
): boolean {
    return (category.archives ?? []).some(
        (a) =>
            a.member_id === memberId &&
            a.from_month <= month &&
            (!a.restored_month || month < a.restored_month),
    );
}

/** The member's archive that is still in place, even if it starts next month. */
export function getActiveArchive(
    category: Category,
    memberId: string,
): CategoryArchive | undefined {
    return (category.archives ?? []).find(
        (a) => a.member_id === memberId && !a.restored_month,
    );
}

/** Categories the member archived, for the "Archived" list. */
export function getArchivedCategories(
    categories: readonly Category[],
    memberId: string,
): Category[] {
    return categories.filter((c) => getActiveArchive(c, memberId));
}

/** The member's own Buffer, else the shared one. */
export function findMemberBuffer(
    categories: readonly Category[],
    memberId: string,
): Category | undefined {
    const buffers = categories.filter((c) => isBufferName(c.name));
    return (
        buffers.find((c) => c.member_id === memberId) ??
        buffers.find((c) => !c.member_id)
    );
}

/**
 * The Buffer rule: money in a category the member doesn't have that month
 * (archived, or someone else's personal one) counts in their Buffer. Null when
 * they have no Buffer: it still counts as spending, under no category.
 */
export function resolveMemberCategory(
    categoryId: string | null | undefined,
    memberId: string,
    month: string,
    categories: readonly Category[],
): string | null | undefined {
    const category = categories.find((c) => c.id === categoryId);
    if (!category) return categoryId;
    const isTheirs = !category.member_id || category.member_id === memberId;
    if (isTheirs && !isCategoryArchived(category, memberId, month)) {
        return categoryId;
    }
    return findMemberBuffer(categories, memberId)?.id ?? null;
}

/**
 * The other person, as far as categories can tell them apart: whoever else has
 * a personal or an archived category. "" when nobody does, which reads as a
 * member with only the shared categories.
 */
export function otherCategoryMember(
    categories: readonly Category[],
    memberId: string,
): string {
    for (const c of categories) {
        for (const id of [c.member_id, ...(c.archives ?? []).map((a) => a.member_id)]) {
            if (id && id !== memberId) return id;
        }
    }
    return "";
}

interface PlanShare {
    category_id: string;
    target_percentage: number;
}

/**
 * The member's plan as it applies to one month. The saved plan leaves archived
 * categories out straight away, so a month before the archive starts gets the
 * category back at the share it had, taken from Buffer.
 *
 * `savedRows` is what the month holds already; its share wins over the one
 * noted when archiving.
 */
export function allocationsForMonth(
    allocations: readonly PlanShare[],
    categories: readonly Category[],
    memberId: string,
    month: string,
    savedRows: readonly { category_id: string; percentage: number }[] = [],
): PlanShare[] {
    const shares = new Map(
        allocations.map((a) => [
            a.category_id,
            Number(a.target_percentage) || 0,
        ]),
    );
    const bufferId = findMemberBuffer(categories, memberId)?.id;

    for (const category of categories) {
        const inPlan = shares.get(category.id) ?? 0;
        if (isCategoryArchived(category, memberId, month)) {
            if (!shares.delete(category.id) || !bufferId) continue;
            shares.set(
                bufferId,
                round8((shares.get(bufferId) ?? 0) + inPlan),
            );
            continue;
        }
        const archive = getActiveArchive(category, memberId);
        if (!archive) continue;
        const saved = savedRows.find((r) => r.category_id === category.id);
        const kept = Number(saved?.percentage ?? archive.percentage) || 0;
        makeRoom(shares, category.id, kept - inPlan, bufferId);
        shares.set(category.id, kept);
    }

    return Array.from(shares, ([category_id, target_percentage]) => ({
        category_id,
        target_percentage,
    }));
}

/**
 * Frees `amount` for one category: from Buffer, then from what is unplanned,
 * and only then from every other category in proportion.
 */
function makeRoom(
    shares: Map<string, number>,
    categoryId: string,
    amount: number,
    bufferId: string | undefined,
): void {
    if (amount <= 0) return;
    const buffer = (bufferId && shares.get(bufferId)) || 0;
    const fromBuffer = Math.min(buffer, amount);
    if (bufferId && fromBuffer > 0) {
        shares.set(bufferId, round8(buffer - fromBuffer));
    }
    const others = [...shares].filter(([id]) => id !== categoryId);
    const total = others.reduce((sum, [, share]) => sum + share, 0);
    // What the category already holds is part of the month too
    const held = shares.get(categoryId) ?? 0;
    const unplanned = Math.max(0, 1 - total - held - fromBuffer);
    const short = amount - fromBuffer - unplanned;
    if (short <= 1e-8 || total <= 0) return;
    for (const [id, share] of others) {
        shares.set(id, round8(Math.max(0, share - (short * share) / total)));
    }
}

/** A plan to save: a category archived since it was opened gives its share to Buffer. */
export function withoutArchivedAllocations<T extends PlanShare>(
    allocations: readonly T[],
    categories: readonly Category[],
    memberId: string,
): T[] {
    const archived = new Set(
        getArchivedCategories(categories, memberId).map((c) => c.id),
    );
    const freed = allocations
        .filter((a) => archived.has(a.category_id))
        .reduce((sum, a) => sum + (Number(a.target_percentage) || 0), 0);
    const kept = allocations.filter((a) => !archived.has(a.category_id));
    if (freed <= 0) return kept;
    const bufferId = findMemberBuffer(categories, memberId)?.id;
    return kept.map((a) =>
        a.category_id === bufferId
            ? {
                  ...a,
                  target_percentage: round8(
                      (Number(a.target_percentage) || 0) + freed,
                  ),
              }
            : a,
    );
}
