/** Pure rules for one account's balance snapshot history. */

import type { AccountSnapshot, AccountSnapshotUpdate } from "../types/finance";

type SnapshotLike = Pick<AccountSnapshot, "id" | "balance" | "snapshot_date">;

/** The newest snapshot by date; on a same-day tie, the later one in the list. */
export function latestSnapshot<T extends SnapshotLike>(
    snapshots: readonly T[],
): T | null {
    let latest: T | null = null;
    for (const snap of snapshots) {
        if (!latest || snap.snapshot_date >= latest.snapshot_date) {
            latest = snap;
        }
    }
    return latest;
}

/** True when `date` is earlier than the account's newest snapshot. */
export function isBackdated(
    date: string,
    snapshots: readonly SnapshotLike[],
): boolean {
    const latest = latestSnapshot(snapshots);
    return !!latest && date < latest.snapshot_date;
}

/**
 * The balance `accounts.balance` should move to after editing or deleting a
 * snapshot, or null when the newest snapshot is unchanged and the live
 * balance must stay as it is.
 */
export function liveBalanceAfterChange(
    before: readonly SnapshotLike[],
    after: readonly SnapshotLike[],
): number | null {
    const prev = latestSnapshot(before);
    const next = latestSnapshot(after);
    if (!next) return null;
    if (prev && prev.id === next.id && prev.balance === next.balance) {
        return null;
    }
    return next.balance;
}

/** One account's snapshots, newest first. */
export function historyNewestFirst<
    T extends SnapshotLike & Pick<AccountSnapshot, "account_id">,
>(snapshots: readonly T[], accountId: string): T[] {
    return snapshots
        .filter((s) => s.account_id === accountId)
        .map((s, i) => ({ s, i }))
        .sort(
            (a, b) =>
                b.s.snapshot_date.localeCompare(a.s.snapshot_date) || b.i - a.i,
        )
        .map(({ s }) => s);
}

/** Rounds the balance to cents and drops unset fields. */
export function normaliseSnapshotUpdate(
    updates: AccountSnapshotUpdate,
): AccountSnapshotUpdate {
    const patch: AccountSnapshotUpdate = {};
    if (updates.balance !== undefined) {
        patch.balance = Math.round(updates.balance * 100) / 100;
    }
    if (updates.snapshot_date) patch.snapshot_date = updates.snapshot_date;
    return patch;
}

/** Throws if another snapshot of the account already sits on `date`. */
export function assertDateFree(
    history: readonly SnapshotLike[],
    snapshotId: string,
    date: string | undefined,
): void {
    if (!date) return;
    if (history.some((s) => s.id !== snapshotId && s.snapshot_date === date)) {
        throw new Error("That date already has a snapshot.");
    }
}

/** Throws when deleting would leave the account with no history. */
export function assertNotOnlySnapshot(history: readonly SnapshotLike[]): void {
    if (history.length <= 1) {
        throw new Error("Can't delete the only snapshot.");
    }
}
