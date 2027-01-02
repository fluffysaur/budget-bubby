/** In-memory mock of the accounts domain. */

import { findMemberById } from "../../lib/members";
import type {
    Account,
    CloseAccountInput,
    CreateAccountInput,
    UpdateAccountInput,
    AccountSnapshot,
    AccountSnapshotUpdate,
    BulkBalanceUpdateItem,
    Perspective,
} from "../../types/finance";
import { daysBetweenISO, getTodayDateString } from "../../lib/dateUtils";
import {
    applySubsetOrder,
    nextSortOrder,
    sortAccounts,
} from "../../lib/accountOrder";
import {
    assertDateFree,
    assertNotOnlySnapshot,
    isBackdated,
    latestSnapshot,
    liveBalanceAfterChange,
    normaliseSnapshotUpdate,
} from "../../lib/accountSnapshots";
import { CLOSE_ACCOUNT_ERRORS, isAccountClosed } from "../../lib/closing";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";

export class AccountsStore {
    constructor(private readonly ctx: MockContext) {}

    async getAccounts(perspective: Perspective): Promise<Account[]> {
        if (perspective === "household") {
            return cloneDeep(sortAccounts(this.ctx.state.accounts));
        }

        const targetMember = findMemberById(
            this.ctx.state.members,
            perspective,
        );

        if (!targetMember) {
            return [];
        }

        const filtered = this.ctx.state.accounts.filter(
            // Joint accounts belong to the household view only.
            (a) => a.owner_id === targetMember.id && !a.is_joint,
        );
        return cloneDeep(sortAccounts(filtered));
    }

    async createAccount(input: CreateAccountInput): Promise<Account> {
        const householdId =
            input.household_id ||
            this.ctx.state.household.id ||
            "hh-00000000-0001";
        const newAccount: Account = {
            id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            household_id: householdId,
            owner_id: input.owner_id,
            name: input.name,
            type: input.type,
            balance: Math.round(input.balance * 100) / 100,
            currency: input.currency || "SGD",
            institution: input.institution || null,
            is_joint: input.is_joint || false,
            notes: input.notes || null,
            cpf_kind: input.type === "CPF" ? (input.cpf_kind ?? null) : null,
            is_new_account: input.is_new_account ?? null,
            sort_order: nextSortOrder(
                this.ctx.state.accounts.filter(
                    (a) =>
                        a.household_id === householdId && a.type === input.type,
                ),
            ),
            updated_at: new Date().toISOString(),
        };

        this.ctx.state.accounts.push(newAccount);

        // Create initial snapshot for the new account
        const snapshot: AccountSnapshot = {
            id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            account_id: newAccount.id,
            household_id: householdId,
            balance: newAccount.balance,
            snapshot_date: getTodayDateString(),
        };
        this.ctx.state.accountSnapshots.push(snapshot);

        this.ctx.persist();
        return cloneDeep(newAccount);
    }

    async updateAccount(
        id: string,
        updates: UpdateAccountInput,
    ): Promise<Account> {
        const account = this.ctx.state.accounts.find((a) => a.id === id);
        if (!account) {
            throw new Error(`Account with id "${id}" not found`);
        }

        if (updates.name !== undefined) account.name = updates.name;
        if (updates.type !== undefined) account.type = updates.type;
        if (updates.institution !== undefined)
            account.institution = updates.institution;
        if (updates.owner_id !== undefined) account.owner_id = updates.owner_id;
        if (updates.is_joint !== undefined) account.is_joint = updates.is_joint;
        if (updates.notes !== undefined) account.notes = updates.notes;
        if (updates.cpf_kind !== undefined) account.cpf_kind = updates.cpf_kind;
        if (updates.is_new_account !== undefined)
            account.is_new_account = updates.is_new_account;
        account.updated_at = new Date().toISOString();

        this.ctx.persist();
        return cloneDeep(account);
    }

    async reorderAccounts(ids: string[]): Promise<void> {
        const first = this.ctx.state.accounts.find((a) => a.id === ids[0]);
        if (!first) return;
        const group = sortAccounts(
            this.ctx.state.accounts.filter(
                (a) =>
                    a.household_id === first.household_id &&
                    a.type === first.type,
            ),
        );
        applySubsetOrder(group, ids).forEach((account, index) => {
            account.sort_order = index;
        });
        this.ctx.persist();
    }

    async deleteAccount(id: string): Promise<void> {
        const idx = this.ctx.state.accounts.findIndex((a) => a.id === id);
        if (idx === -1) {
            throw new Error(`Account with id "${id}" not found`);
        }

        this.ctx.state.accounts.splice(idx, 1);
        // Cascade delete snapshots
        this.ctx.state.accountSnapshots =
            this.ctx.state.accountSnapshots.filter((s) => s.account_id !== id);

        this.ctx.persist();
    }

    /** Mirrors the `close_account()` SQL function: checks first, then saves. */
    async closeAccount(
        id: string,
        { moveTo }: CloseAccountInput,
    ): Promise<Account> {
        const account = this.ctx.state.accounts.find((a) => a.id === id);
        if (!account) throw new Error(CLOSE_ACCOUNT_ERRORS.account_not_found);
        this.assertOpen(account);

        const target = moveTo
            ? this.ctx.state.accounts.find((a) => a.id === moveTo)
            : undefined;
        if (moveTo) {
            if (
                !target ||
                target.id === id ||
                target.household_id !== account.household_id ||
                isAccountClosed(target)
            ) {
                throw new Error(CLOSE_ACCOUNT_ERRORS.move_target_invalid);
            }
            if (target.currency !== account.currency) {
                throw new Error(CLOSE_ACCOUNT_ERRORS.move_target_currency);
            }
        }

        const today = getTodayDateString();
        const newest = latestSnapshot(
            this.ctx.state.accountSnapshots.filter(
                (s) => s.account_id === id || s.account_id === target?.id,
            ),
        )?.snapshot_date;
        const closedOn = newest && newest > today ? newest : today;
        if (daysBetweenISO(today, closedOn) > 1) {
            throw new Error(CLOSE_ACCOUNT_ERRORS.future_balance);
        }

        if (target && account.balance !== 0) {
            this.applyBalance(
                target,
                target.balance + account.balance,
                undefined,
                closedOn,
            );
        }
        this.applyBalance(account, 0, undefined, closedOn);
        account.closed_at = closedOn;
        this.ctx.persist();
        return cloneDeep(account);
    }

    async reopenAccount(id: string): Promise<Account> {
        const account = this.ctx.state.accounts.find((a) => a.id === id);
        if (!account) throw new Error(CLOSE_ACCOUNT_ERRORS.account_not_found);
        account.closed_at = null;
        account.updated_at = new Date().toISOString();
        this.ctx.persist();
        return cloneDeep(account);
    }

    private assertOpen(account: Account | undefined): void {
        if (account && isAccountClosed(account)) {
            throw new Error(CLOSE_ACCOUNT_ERRORS.account_closed);
        }
    }

    async updateAccountBalance(
        accountId: string,
        newBalance: number,
        notes?: string,
        date?: string,
    ): Promise<Account> {
        const account = this.ctx.state.accounts.find((a) => a.id === accountId);
        if (!account) {
            throw new Error(`Account with id "${accountId}" not found`);
        }
        this.assertOpen(account);
        this.applyBalance(account, newBalance, notes, date);
        this.ctx.persist();
        return cloneDeep(account);
    }

    /**
     * Saves one balance entry in memory. A date before the newest snapshot
     * only fills in history; a same-day entry replaces that day's snapshot.
     */
    private applyBalance(
        account: Account,
        newBalance: number,
        notes: string | null | undefined,
        date: string | undefined,
    ): void {
        const accountId = account.id;
        const rounded = Math.round(newBalance * 100) / 100;
        const snapDate = date || getTodayDateString();
        const snapMonth = snapDate.slice(0, 7);
        const history = this.ctx.state.accountSnapshots.filter(
            (s) => s.account_id === accountId,
        );

        if (!isBackdated(snapDate, history)) {
            account.balance = rounded;
            account.updated_at = new Date().toISOString();
        }
        if (notes !== undefined) {
            account.notes = notes || null;
        }

        const existingIdx = this.ctx.state.accountSnapshots.findIndex(
            (s) => s.account_id === accountId && s.snapshot_date === snapDate,
        );
        if (existingIdx >= 0) {
            this.ctx.state.accountSnapshots[existingIdx] = {
                ...this.ctx.state.accountSnapshots[existingIdx],
                balance: rounded,
            };
            return;
        }

        // A real entry replaces the seeded month-end placeholder for its month.
        this.ctx.state.accountSnapshots =
            this.ctx.state.accountSnapshots.filter(
                (s) =>
                    !(
                        s.account_id === accountId &&
                        s.snapshot_date.startsWith(snapMonth) &&
                        s.id.startsWith("snap-acc-")
                    ),
            );
        this.ctx.state.accountSnapshots.push({
            id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            account_id: accountId,
            household_id: account.household_id,
            balance: rounded,
            snapshot_date: snapDate,
        });
    }

    async bulkUpdateAccountBalances(
        updates: BulkBalanceUpdateItem[],
        snapshotDate: string,
    ): Promise<Account[]> {
        for (const { accountId } of updates) {
            this.assertOpen(
                this.ctx.state.accounts.find((a) => a.id === accountId),
            );
        }
        const updatedAccounts: Account[] = [];
        for (const item of updates) {
            const account = this.ctx.state.accounts.find(
                (a) => a.id === item.accountId,
            );
            if (!account) continue;
            this.applyBalance(
                account,
                Number(item.balance),
                item.notes,
                snapshotDate,
            );
            updatedAccounts.push(cloneDeep(account));
        }
        this.ctx.persist();
        return updatedAccounts;
    }

    private findSnapshot(snapshotId: string): AccountSnapshot {
        const snap = this.ctx.state.accountSnapshots.find(
            (s) => s.id === snapshotId,
        );
        if (!snap) throw new Error(`Snapshot "${snapshotId}" not found`);
        return snap;
    }

    /** A closed account's newest snapshot is its S$0, and stays that way. */
    private assertLiveBalanceCanChange(
        accountId: string,
        before: AccountSnapshot[],
        after: AccountSnapshot[],
    ): void {
        if (liveBalanceAfterChange(before, after) === null) return;
        this.assertOpen(
            this.ctx.state.accounts.find((a) => a.id === accountId),
        );
    }

    /** Moves the account's live balance when the newest snapshot changed. */
    private syncLiveBalance(
        accountId: string,
        before: AccountSnapshot[],
    ): void {
        const after = this.ctx.state.accountSnapshots.filter(
            (s) => s.account_id === accountId,
        );
        const balance = liveBalanceAfterChange(before, after);
        const account = this.ctx.state.accounts.find((a) => a.id === accountId);
        if (balance !== null && account) account.balance = balance;
    }

    async updateAccountSnapshot(
        snapshotId: string,
        updates: AccountSnapshotUpdate,
    ): Promise<AccountSnapshot> {
        const current = this.findSnapshot(snapshotId);
        const before = cloneDeep(
            this.ctx.state.accountSnapshots.filter(
                (s) => s.account_id === current.account_id,
            ),
        );
        const patch = normaliseSnapshotUpdate(updates);
        assertDateFree(before, snapshotId, patch.snapshot_date);
        this.assertLiveBalanceCanChange(
            current.account_id,
            before,
            before.map((s) => (s.id === snapshotId ? { ...s, ...patch } : s)),
        );

        const updated = { ...current, ...patch };
        this.ctx.state.accountSnapshots = this.ctx.state.accountSnapshots.map(
            (s) => (s.id === snapshotId ? updated : s),
        );
        this.syncLiveBalance(current.account_id, before);
        this.ctx.persist();
        return cloneDeep(updated);
    }

    async deleteAccountSnapshot(snapshotId: string): Promise<void> {
        const current = this.findSnapshot(snapshotId);
        const before = this.ctx.state.accountSnapshots.filter(
            (s) => s.account_id === current.account_id,
        );
        assertNotOnlySnapshot(before);
        this.assertLiveBalanceCanChange(
            current.account_id,
            before,
            before.filter((s) => s.id !== snapshotId),
        );

        this.ctx.state.accountSnapshots =
            this.ctx.state.accountSnapshots.filter((s) => s.id !== snapshotId);
        this.syncLiveBalance(current.account_id, before);
        this.ctx.persist();
    }

    async getAccountSnapshots(accountId: string): Promise<AccountSnapshot[]> {
        const snapshots = this.ctx.state.accountSnapshots
            .filter((s) => s.account_id === accountId)
            .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
        return cloneDeep(snapshots);
    }

    async getAllAccountSnapshots(
        perspective?: Perspective,
    ): Promise<AccountSnapshot[]> {
        if (!perspective || perspective === "household") {
            return cloneDeep(
                [...this.ctx.state.accountSnapshots].sort((a, b) =>
                    a.snapshot_date.localeCompare(b.snapshot_date),
                ),
            );
        }

        const visibleAccounts = await this.getAccounts(perspective);
        const visibleIds = new Set(visibleAccounts.map((a) => a.id));
        return cloneDeep(
            this.ctx.state.accountSnapshots
                .filter((s) => visibleIds.has(s.account_id))
                .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date)),
        );
    }
}
