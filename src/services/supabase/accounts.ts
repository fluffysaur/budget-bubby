/** Supabase queries for the accounts domain. */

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
import { getTodayDateString } from "../../lib/dateUtils";
import { isValidUuid } from "../../lib/uuid";
import {
    applySubsetOrder,
    nextSortOrder,
    sortAccounts,
} from "../../lib/accountOrder";
import {
    assertDateFree,
    assertNotOnlySnapshot,
    isBackdated,
    liveBalanceAfterChange,
    normaliseSnapshotUpdate,
} from "../../lib/accountSnapshots";
import { CLOSE_ACCOUNT_ERRORS, isAccountClosed } from "../../lib/closing";
import {
    columnSupport,
    fetchAllPages,
    isMissingColumnError,
    type PaginatableQuery,
} from "./shared";
import type { SupabaseContext } from "./context";

/** The reason `close_account()` gave, worded for the person closing it. */
function closeAccountError(error: { message: string }): unknown {
    const text =
        CLOSE_ACCOUNT_ERRORS[
            error.message as keyof typeof CLOSE_ACCOUNT_ERRORS
        ];
    return text ? new Error(text) : error;
}

export class AccountsStore {
    constructor(private readonly ctx: SupabaseContext) {}

    async getAccounts(perspective: Perspective): Promise<Account[]> {
        const client = this.ctx.getClient();
        let query = client.from("accounts").select("*");

        if (perspective !== "household") {
            // A member perspective is that member's id. Anything else (e.g. a
            // legacy partner slot) matches no member, so it shows nothing.
            if (!isValidUuid(perspective)) {
                return [];
            }
            // Joint accounts belong to the household view only.
            query = query
                .eq("owner_id", perspective)
                .or("is_joint.is.null,is_joint.eq.false");
        }

        const { data, error } = await query
            .order("sort_order", { ascending: true, nullsFirst: false })
            .order("name");
        if (error) throw error;
        return (data || []) as Account[];
    }

    async createAccount(input: CreateAccountInput): Promise<Account> {
        const client = this.ctx.getClient();
        const householdId = isValidUuid(input.household_id)
            ? input.household_id
            : await this.ctx.getHouseholdId();
        const balance = Math.round(input.balance * 100) / 100;

        const { data: group, error: groupError } = await client
            .from("accounts")
            .select("sort_order")
            .eq("household_id", householdId)
            .eq("type", input.type);
        if (groupError) throw groupError;

        const { data, error } = await client
            .from("accounts")
            .insert({
                household_id: householdId,
                owner_id: input.owner_id,
                name: input.name,
                type: input.type,
                balance,
                currency: input.currency || "SGD",
                institution: input.institution || null,
                is_joint: input.is_joint || false,
                notes: input.notes || null,
                sort_order: nextSortOrder(group ?? []),
                cpf_kind:
                    input.type === "CPF" ? (input.cpf_kind ?? null) : null,
                // Sent only when chosen, so a $0 account still saves before
                // the column's migration has run.
                ...(input.is_new_account != null
                    ? { is_new_account: input.is_new_account }
                    : {}),
            })
            .select()
            .single();

        if (error) throw error;
        const createdAccount = data as Account;

        // Record initial snapshot
        await client.from("account_snapshots").insert({
            account_id: createdAccount.id,
            household_id: householdId,
            balance,
            snapshot_date: getTodayDateString(),
        });

        return createdAccount;
    }

    async updateAccount(
        id: string,
        updates: UpdateAccountInput,
    ): Promise<Account> {
        const client = this.ctx.getClient();
        const payload: Record<string, unknown> = {
            updated_at: new Date().toISOString(),
        };
        if (updates.name !== undefined) payload.name = updates.name;
        if (updates.type !== undefined) payload.type = updates.type;
        if (updates.institution !== undefined)
            payload.institution = updates.institution;
        if (updates.owner_id !== undefined) payload.owner_id = updates.owner_id;
        if (updates.is_joint !== undefined) payload.is_joint = updates.is_joint;
        if (updates.notes !== undefined) payload.notes = updates.notes;
        if (updates.cpf_kind !== undefined) payload.cpf_kind = updates.cpf_kind;
        if (updates.is_new_account !== undefined)
            payload.is_new_account = updates.is_new_account;

        const { data, error } = await client
            .from("accounts")
            .update(payload)
            .eq("id", id)
            .select()
            .single();

        if (error) throw error;
        return data as Account;
    }

    /**
     * Saves the order of accounts within one type group. Writes only
     * `sort_order`: touching `updated_at` would clear stale-balance warnings.
     */
    async reorderAccounts(ids: string[]): Promise<void> {
        const client = this.ctx.getClient();
        const { data, error } = await client
            .from("accounts")
            .select("id, household_id, type, name, sort_order");
        if (error) throw error;

        const rows = (data || []) as Pick<
            Account,
            "id" | "household_id" | "type" | "name" | "sort_order"
        >[];
        const first = rows.find((row) => row.id === ids[0]);
        if (!first) return;

        const group = sortAccounts(
            rows.filter(
                (row) =>
                    row.household_id === first.household_id &&
                    row.type === first.type,
            ),
        );
        const results = await Promise.all(
            applySubsetOrder(group, ids).flatMap((row, index) =>
                row.sort_order === index
                    ? []
                    : [
                          client
                              .from("accounts")
                              .update({ sort_order: index })
                              .eq("id", row.id),
                      ],
            ),
        );
        const failed = results.find((result) => result.error);
        if (failed) throw failed.error;
    }

    async deleteAccount(id: string): Promise<void> {
        const client = this.ctx.getClient();
        const { error } = await client.from("accounts").delete().eq("id", id);
        if (error) throw error;
    }

    /** False until the live DB has the closing columns and function. */
    async supportsClosing(): Promise<boolean> {
        if (columnSupport.closing === undefined) {
            const { error } = await this.ctx
                .getClient()
                .from("accounts")
                .select("closed_at")
                .limit(1);
            if (error && !isMissingColumnError(error)) throw error;
            columnSupport.closing = !error;
        }
        return columnSupport.closing;
    }

    async closeAccount(
        id: string,
        { moveTo }: CloseAccountInput,
    ): Promise<Account> {
        const { data, error } = await this.ctx
            .getClient()
            .rpc("close_account", {
                p_account_id: id,
                p_move_to: moveTo,
                p_closed_on: getTodayDateString(),
            });
        if (error) throw closeAccountError(error);
        return data as Account;
    }

    async reopenAccount(id: string): Promise<Account> {
        const { data, error } = await this.ctx
            .getClient()
            .from("accounts")
            .update({ closed_at: null, updated_at: new Date().toISOString() })
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;
        return data as Account;
    }

    async updateAccountBalance(
        accountId: string,
        newBalance: number,
        notes?: string,
        date?: string,
    ): Promise<Account> {
        const client = this.ctx.getClient();
        const rounded = Math.round(newBalance * 100) / 100;
        const snapDate = date || getTodayDateString();

        // A date before the newest snapshot only fills in history; the live
        // balance belongs to the newest snapshot.
        const history = await this.getAccountSnapshots(accountId);
        const backdated = isBackdated(snapDate, history);

        const updates: Record<string, unknown> = {};
        if (!backdated) {
            updates.balance = rounded;
            updates.updated_at = new Date().toISOString();
        }
        if (notes !== undefined) {
            updates.notes = notes || null;
        }

        const { data, error } =
            Object.keys(updates).length > 0
                ? await client
                      .from("accounts")
                      .update(updates)
                      .eq("id", accountId)
                      .select()
                      .single()
                : await client
                      .from("accounts")
                      .select()
                      .eq("id", accountId)
                      .single();
        // 23514: the DB refuses to put money on a closed account
        if (
            error?.code === "23514" ||
            (data && isAccountClosed(data as Account))
        ) {
            throw new Error(CLOSE_ACCOUNT_ERRORS.account_closed);
        }
        if (error) throw error;

        const updatedAccount = data as Account;

        try {
            await this.upsertSnapshot(
                accountId,
                updatedAccount.household_id,
                rounded,
                snapDate,
            );
        } catch (snapError) {
            // A backdated save is only a snapshot, so its failure is the
            // save's failure. A live save already moved the balance.
            if (backdated) throw snapError;
            console.warn("Failed to save account snapshot:", snapError);
        }

        return updatedAccount;
    }

    /** One snapshot per account per day: update that day's row, else insert. */
    private async upsertSnapshot(
        accountId: string,
        householdId: string,
        balance: number,
        snapshotDate: string,
    ): Promise<void> {
        const client = this.ctx.getClient();
        const { data, error } = await client
            .from("account_snapshots")
            .update({ balance })
            .eq("account_id", accountId)
            .eq("snapshot_date", snapshotDate)
            .select("id");
        if (error) throw error;
        if (data && data.length > 0) return;

        const { error: insertError } = await client
            .from("account_snapshots")
            .insert({
                account_id: accountId,
                household_id: householdId,
                balance,
                snapshot_date: snapshotDate,
            });
        if (insertError) throw insertError;
    }

    private async getSnapshot(snapshotId: string): Promise<AccountSnapshot> {
        const client = this.ctx.getClient();
        const { data, error } = await client
            .from("account_snapshots")
            .select("*")
            .eq("id", snapshotId)
            .single();
        if (error) throw error;
        return data as AccountSnapshot;
    }

    /** A closed account's newest snapshot is its S$0, and stays that way. */
    private async assertLiveBalanceCanChange(
        accountId: string,
        before: AccountSnapshot[],
        after: AccountSnapshot[],
    ): Promise<void> {
        if (liveBalanceAfterChange(before, after) === null) return;
        const { data, error } = await this.ctx
            .getClient()
            .from("accounts")
            .select("*")
            .eq("id", accountId)
            .single();
        if (error) throw error;
        if (isAccountClosed(data as Account)) {
            throw new Error(CLOSE_ACCOUNT_ERRORS.account_closed);
        }
    }

    /** Moves `accounts.balance` when the newest snapshot changed. */
    private async syncLiveBalance(
        accountId: string,
        before: AccountSnapshot[],
        after: AccountSnapshot[],
    ): Promise<void> {
        const balance = liveBalanceAfterChange(before, after);
        if (balance === null) return;
        const { error } = await this.ctx
            .getClient()
            .from("accounts")
            .update({ balance })
            .eq("id", accountId);
        if (error) throw error;
    }

    async updateAccountSnapshot(
        snapshotId: string,
        updates: AccountSnapshotUpdate,
    ): Promise<AccountSnapshot> {
        const client = this.ctx.getClient();
        const current = await this.getSnapshot(snapshotId);
        const history = await this.getAccountSnapshots(current.account_id);
        const patch = normaliseSnapshotUpdate(updates);
        assertDateFree(history, snapshotId, patch.snapshot_date);
        await this.assertLiveBalanceCanChange(
            current.account_id,
            history,
            history.map((s) => (s.id === snapshotId ? { ...s, ...patch } : s)),
        );

        const { data, error } = await client
            .from("account_snapshots")
            .update(patch)
            .eq("id", snapshotId)
            .select()
            .single();
        if (error) throw error;
        const updated = data as AccountSnapshot;

        await this.syncLiveBalance(
            current.account_id,
            history,
            history.map((s) => (s.id === snapshotId ? updated : s)),
        );
        return updated;
    }

    async deleteAccountSnapshot(snapshotId: string): Promise<void> {
        const client = this.ctx.getClient();
        const current = await this.getSnapshot(snapshotId);
        const history = await this.getAccountSnapshots(current.account_id);
        assertNotOnlySnapshot(history);
        await this.assertLiveBalanceCanChange(
            current.account_id,
            history,
            history.filter((s) => s.id !== snapshotId),
        );

        const { error } = await client
            .from("account_snapshots")
            .delete()
            .eq("id", snapshotId);
        if (error) throw error;

        await this.syncLiveBalance(
            current.account_id,
            history,
            history.filter((s) => s.id !== snapshotId),
        );
    }

    async bulkUpdateAccountBalances(
        updates: BulkBalanceUpdateItem[],
        snapshotDate: string,
    ): Promise<Account[]> {
        const snapDate = snapshotDate || getTodayDateString();
        const results: Account[] = [];
        for (const item of updates) {
            const updated = await this.updateAccountBalance(
                item.accountId,
                item.balance,
                item.notes ?? undefined,
                snapDate,
            );
            results.push(updated);
        }
        return results;
    }

    async getAccountSnapshots(accountId: string): Promise<AccountSnapshot[]> {
        const client = this.ctx.getClient();
        const { data, error } = await client
            .from("account_snapshots")
            .select("*")
            .eq("account_id", accountId)
            .order("snapshot_date", { ascending: true });
        if (error) throw error;
        return (data || []) as AccountSnapshot[];
    }

    async getAllAccountSnapshots(
        perspective?: Perspective,
    ): Promise<AccountSnapshot[]> {
        const client = this.ctx.getClient();
        const fetchedSnaps = await fetchAllPages<AccountSnapshot>(
            () =>
                client
                    .from("account_snapshots")
                    .select("*")
                    .order("snapshot_date", {
                        ascending: false,
                    }) as unknown as PaginatableQuery<AccountSnapshot>,
        );
        const allSnaps = [...fetchedSnaps].sort((a, b) =>
            a.snapshot_date.localeCompare(b.snapshot_date),
        );

        if (!perspective || perspective === "household") {
            return allSnaps;
        }

        const visibleAccounts = await this.getAccounts(perspective);
        const visibleIds = new Set(visibleAccounts.map((a) => a.id));
        return allSnaps.filter((s) => visibleIds.has(s.account_id));
    }
}
