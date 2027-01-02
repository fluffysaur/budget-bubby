/**
 * The order of everything in Sort: captures, and your halves of shared spends
 * (#514). Halves come after the captures that still need an answer and before
 * the ones ready to save.
 */

import type { Expense } from "../../types/finance";
import { sortOrder, type SortGroup, type SortView } from "./sortViews";

export function settleOrder(
    groups: readonly SortGroup[],
    halfIds: readonly string[],
): string[] {
    return [
        ...sortOrder(groups.filter((g) => g.id !== "ready")),
        ...halfIds,
        ...sortOrder(groups.filter((g) => g.id === "ready")),
    ];
}

export type QueueEntry =
    | { id: string; view: SortView; half?: undefined }
    | { id: string; half: Expense; view?: undefined };

/** What arrived since the order was settled goes last. */
export function buildQueue(
    views: readonly SortView[],
    halves: readonly Expense[],
    order: readonly string[],
): QueueEntry[] {
    const rank = new Map(order.map((id, i) => [id, i]));
    const at = (id: string) => rank.get(id) ?? order.length;
    return [
        ...views.map((view) => ({ id: view.item.id, view })),
        ...halves.map((half) => ({ id: half.id, half })),
    ].sort((a, b) => at(a.id) - at(b.id));
}

/** The entry after `id` once it is gone: the one that followed, else the first. */
export function entryAfter(
    queue: readonly QueueEntry[],
    id: string,
): QueueEntry | undefined {
    const index = queue.findIndex((e) => e.id === id);
    const next = queue[index + 1];
    if (index >= 0 && next) return next;
    return queue.find((e) => e.id !== id);
}
