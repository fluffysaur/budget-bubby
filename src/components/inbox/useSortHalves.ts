/**
 * Your halves of shared spends during one visit to Sort (#514): which are
 * still waiting, sorting one, "Always use …", and undoing both.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import {
    useDeleteSharedCategoryRuleMutation,
    useSetSharedCategoryRuleMutation,
    useSharedCategoryRulesQuery,
    useSortSharedHalfMutation,
} from "../../hooks/finance/sharedHalves";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import { findMemberBuffer } from "../../lib/categoryArchives";
import { isHalfGone } from "../../lib/inbox/yourHalf";
import type { Category, Expense } from "../../types/finance";

const QUIET = { quiet: true };

export interface HalfFailure {
    categoryId: string;
    message: string;
}

/** One sorted half, until the sheet closes. */
export interface HalfSort {
    expense: Expense;
    /** Rejects when it couldn't be saved; the card is back by then. */
    saved: Promise<void>;
    /** Takes back the choice, and "Always" when that was used. */
    undo: () => Promise<void>;
    /** Not set after "Keep in Buffer", which isn't offered to be remembered. */
    remember?: {
        category: string;
        source: string;
        /** Resolves to how many other waiting spends it sorted too. */
        run: () => Promise<number>;
    };
}

export function useSortHalves(
    source: readonly Expense[],
    categories: readonly Category[],
) {
    const { me } = useLoggedInMember();
    const memberId = me?.id ?? "";
    const { mutateAsync: sortHalf } = useSortSharedHalfMutation(QUIET);
    const { mutateAsync: setRule } = useSetSharedCategoryRuleMutation(QUIET);
    const { mutateAsync: deleteRule } =
        useDeleteSharedCategoryRuleMutation(QUIET);
    const { data: rules } = useSharedCategoryRulesQuery();

    /** Gone from here, whatever a refetch in between still says. */
    const [sorted, setSorted] = useState<ReadonlySet<string>>(new Set());
    /** Brought back by an undo the server may not have caught up with. */
    const [restored, setRestored] = useState<Record<string, Expense>>({});
    const [failures, setFailures] = useState<Record<string, HalfFailure>>({});
    /** One change at a time per spend, so an undo waits for its save. */
    const pending = useRef(new Map<string, Promise<unknown>>());

    const halves = useMemo(() => {
        const listed = new Set(source.map((e) => e.id));
        return [
            ...source,
            ...Object.values(restored).filter((e) => !listed.has(e.id)),
        ].filter((e) => !sorted.has(e.id));
    }, [source, restored, sorted]);

    const queued = useCallback(
        <T>(id: string, run: () => Promise<T>): Promise<T> => {
            const before = pending.current.get(id) ?? Promise.resolve();
            const mine = before.then(run, run);
            pending.current.set(id, mine);
            return mine;
        },
        [],
    );

    const takeOff = (expenses: readonly Expense[]) => {
        const ids = expenses.map((e) => e.id);
        setSorted((prev) => new Set([...prev, ...ids]));
    };
    const putBack = (expenses: readonly Expense[]) => {
        const ids = new Set(expenses.map((e) => e.id));
        setRestored((prev) => ({
            ...prev,
            ...Object.fromEntries(expenses.map((e) => [e.id, e])),
        }));
        setSorted((prev) => new Set([...prev].filter((id) => !ids.has(id))));
    };

    const sort = (expense: Expense, categoryId: string): HalfSort => {
        const half = (spend: Expense, category_id: string | null) => ({
            expense_id: spend.id,
            member_id: memberId,
            category_id,
        });
        /** What "Always" did, so that undo can reverse it. */
        let always: { previous?: string; others: Expense[] } | null = null;
        let undone = false;

        takeOff([expense]);
        setFailures((prev) => {
            if (!(expense.id in prev)) return prev;
            const rest = { ...prev };
            delete rest[expense.id];
            return rest;
        });
        const saved = queued(expense.id, async () => {
            await sortHalf(half(expense, categoryId));
        }).catch((err: unknown) => {
            // A spend that's gone stays gone: there is nothing to sort
            if (!isHalfGone(err) && !undone) {
                putBack([expense]);
                setFailures((prev) => ({
                    ...prev,
                    [expense.id]: {
                        categoryId,
                        message:
                            err instanceof Error ? err.message : "Try again.",
                    },
                }));
            }
            throw err;
        });

        const undo = () => {
            undone = true;
            putBack([expense]);
            // Read inside the queue: "Always" may still be saving before it
            return queued(expense.id, async () => {
                const rule = always && {
                    member_id: memberId,
                    source_category_id: expense.category_id!,
                };
                if (rule) {
                    // The rule first, or it would sort these again
                    const restoredRule =
                        always?.previous &&
                        (await setRule({
                            ...rule,
                            category_id: always.previous,
                        }).then(
                            () => true,
                            () => false,
                        ));
                    if (!restoredRule) await deleteRule(rule);
                }
                const others = always?.others ?? [];
                putBack(others);
                for (const spend of [expense, ...others]) {
                    await sortHalf(half(spend, null)).catch((err: unknown) => {
                        if (!isHalfGone(err)) throw err;
                    });
                }
            }).catch((err: unknown) => {
                takeOff([expense, ...(always?.others ?? [])]);
                undone = false;
                throw err;
            });
        };

        const picked = categories.find((c) => c.id === categoryId);
        const from = categories.find((c) => c.id === expense.category_id);
        const isBuffer =
            findMemberBuffer(categories, memberId)?.id === categoryId;
        const run = () => {
            const source_category_id = expense.category_id!;
            const waiting = halves.filter(
                (e) =>
                    e.id !== expense.id && e.category_id === source_category_id,
            );
            const previous = rules?.find(
                (r) => r.source_category_id === source_category_id,
            )?.category_id;
            return queued(expense.id, async () => {
                const ids = await setRule({
                    member_id: memberId,
                    source_category_id,
                    category_id: categoryId,
                });
                const others = waiting.filter((e) => ids.includes(e.id));
                always = { previous, others };
                takeOff(others);
                return others.length;
            });
        };

        return {
            expense,
            saved,
            undo,
            remember:
                isBuffer || !picked || !from
                    ? undefined
                    : { category: picked.name, source: from.name, run },
        };
    };

    return { halves, failures, sort, memberId };
}
