/**
 * The share calculator on a Sort Spend card: you paid for a group and want to
 * log only your part. Pure.
 */

import type { ExpenseFormDraft } from "../expenseFormDraft";

export const MAX_SPLIT_PEOPLE = 20;

/** The draft before the split, which going back to one person restores. */
export type SplitBase = Pick<
    ExpenseFormDraft,
    "amount" | "isShared" | "splitRatio"
>;

export interface SplitState {
    /** How many people the bill is split between. */
    people: number;
    /** Shares you are paying for: 1 is just you, 2 is you and your partner. */
    mine: 1 | 2;
    /** Set while split. Its amount is the bill's total. */
    base?: SplitBase;
}

export const NO_SPLIT: SplitState = { people: 1, mine: 1 };

export function shareOf(total: number, { people, mine }: SplitState): number {
    if (people <= 1) return total;
    return Math.round(((total * Math.min(mine, people)) / people) * 100) / 100;
}

/** The first line of the notes that the calculator owns. */
const SPLIT_NOTE_RE = /^Split \d+ ways from [^\n]*(\n|$)/;

/** Replaces the calculator's line and leaves anything typed alone. */
export function withSplitNote(remarks: string, note: string | null): string {
    const rest = remarks.replace(SPLIT_NOTE_RE, "");
    if (!note) return rest;
    return rest ? `${note}\n${rest}` : note;
}

function splitNote({ people, mine }: SplitState, totalLabel: string): string {
    return `Split ${people} ways from ${totalLabel}${mine === 2 ? ", for 2 people" : ""}`;
}

/**
 * The draft and split after a change. Splits the amount on the card, so a
 * corrected total counts. Paying for two marks it Shared.
 */
export function applySplit(
    draft: Pick<
        ExpenseFormDraft,
        "amount" | "remarks" | "isShared" | "splitRatio"
    >,
    previous: SplitState,
    next: SplitState,
    formatTotal: (total: number) => string,
): { split: SplitState; patch: Partial<ExpenseFormDraft> } {
    const base: SplitBase = previous.base ?? {
        amount: draft.amount,
        isShared: draft.isShared,
        splitRatio: draft.splitRatio,
    };
    if (next.people <= 1) {
        return {
            split: NO_SPLIT,
            patch: { ...base, remarks: withSplitNote(draft.remarks, null) },
        };
    }
    const split: SplitState = { people: next.people, mine: next.mine, base };
    const patch: Partial<ExpenseFormDraft> = {
        amount: shareOf(base.amount, split),
        remarks: withSplitNote(
            draft.remarks,
            splitNote(split, formatTotal(base.amount)),
        ),
    };
    if (next.mine !== previous.mine) {
        patch.isShared = next.mine === 2;
        patch.splitRatio = 0.5;
    }
    return { split, patch };
}

/** One more or one fewer person, within 1 to MAX_SPLIT_PEOPLE. */
export function stepPeople(
    split: SplitState,
    by: 1 | -1,
    isShared: boolean,
): SplitState {
    const people = Math.min(
        MAX_SPLIT_PEOPLE,
        Math.max(1, split.people + by),
    );
    if (people === 1) return NO_SPLIT;
    // Starting a split on a Shared purchase: it is for both of you
    const mine = split.people === 1 && isShared ? 2 : split.mine;
    return { people, mine };
}
