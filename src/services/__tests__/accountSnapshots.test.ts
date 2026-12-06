import { beforeEach, describe, expect, it } from "vitest";
import { AccountsStore as MockAccounts } from "../mock/accounts";
import { MockContext } from "../mock/context";
import { AccountsStore as SupabaseAccounts } from "../supabase/accounts";
import type { SupabaseContext } from "../supabase/context";
import type { Account, AccountSnapshot } from "../../types/finance";

const account = {
    id: "acc",
    household_id: "h",
    name: "Savings",
    type: "Cash",
    balance: 300,
    notes: null,
} as unknown as Account;

const seedSnapshots = (): AccountSnapshot[] => [
    {
        id: "s1",
        account_id: "acc",
        household_id: "h",
        balance: 100,
        snapshot_date: "2026-09-30",
    },
    {
        id: "s2",
        account_id: "acc",
        household_id: "h",
        balance: 200,
        snapshot_date: "2026-10-31",
    },
    {
        id: "s3",
        account_id: "acc",
        household_id: "h",
        balance: 300,
        snapshot_date: "2026-11-30",
    },
];

describe("account snapshots (mock store)", () => {
    let ctx: MockContext;
    let store: MockAccounts;

    beforeEach(() => {
        ctx = new MockContext();
        ctx.state.accounts = [{ ...account }];
        ctx.state.accountSnapshots = seedSnapshots();
        store = new MockAccounts(ctx);
    });

    const live = () => ctx.state.accounts[0].balance;
    const snaps = () => ctx.state.accountSnapshots;

    it("a backdated save writes history only", async () => {
        await store.updateAccountBalance("acc", 150, undefined, "2026-10-15");
        expect(live()).toBe(300);
        expect(
            snaps().find((s) => s.snapshot_date === "2026-10-15")?.balance,
        ).toBe(150);
    });

    it("a backdated bulk save writes history only", async () => {
        await store.bulkUpdateAccountBalances(
            [{ accountId: "acc", balance: 150, newBalance: 150 }],
            "2026-10-15",
        );
        expect(live()).toBe(300);
        expect(snaps()).toHaveLength(4);
    });

    it("a newer save moves the live balance", async () => {
        await store.updateAccountBalance("acc", 400, undefined, "2026-12-01");
        expect(live()).toBe(400);
    });

    it("a same-day save updates that day's row in place", async () => {
        await store.updateAccountBalance("acc", 210, undefined, "2026-10-31");
        await store.bulkUpdateAccountBalances(
            [{ accountId: "acc", balance: 220, newBalance: 220 }],
            "2026-10-31",
        );
        const sameDay = snaps().filter((s) => s.snapshot_date === "2026-10-31");
        expect(sameDay).toEqual([
            expect.objectContaining({ id: "s2", balance: 220 }),
        ]);
        expect(live()).toBe(300);
    });

    it("editing the newest snapshot syncs the live balance", async () => {
        await store.updateAccountSnapshot("s3", { balance: 333.333 });
        expect(live()).toBe(333.33);
    });

    it("editing an older snapshot leaves the live balance", async () => {
        await store.updateAccountSnapshot("s1", { balance: 999 });
        expect(live()).toBe(300);
    });

    it("refuses to move a snapshot onto a taken date", async () => {
        await expect(
            store.updateAccountSnapshot("s1", { snapshot_date: "2026-10-31" }),
        ).rejects.toThrow("already has a snapshot");
    });

    it("deleting the newest snapshot falls back to the next one", async () => {
        await store.deleteAccountSnapshot("s3");
        expect(live()).toBe(200);
        expect(snaps()).toHaveLength(2);
    });

    it("refuses to delete the only snapshot", async () => {
        ctx.state.accountSnapshots = [seedSnapshots()[0]];
        await expect(store.deleteAccountSnapshot("s1")).rejects.toThrow(
            "only snapshot",
        );
        expect(live()).toBe(300);
    });
});

/** A chainable stand-in for the Supabase client that records each call. */
function fakeSupabase(snapshots: AccountSnapshot[]) {
    type Op = {
        table: string;
        kind: "select" | "update" | "insert" | "delete";
        payload?: Record<string, unknown>;
        filters: Record<string, unknown>;
    };
    const ops: Op[] = [];

    const resolve = (op: Op) => {
        if (op.table === "accounts") {
            return { data: { ...account, ...op.payload }, error: null };
        }
        const matches = snapshots.filter((s) =>
            Object.entries(op.filters).every(
                ([k, v]) => (s as unknown as Record<string, unknown>)[k] === v,
            ),
        );
        if (op.kind === "update") {
            return {
                data: op.filters.id
                    ? { ...matches[0], ...op.payload }
                    : matches.map((s) => ({ id: s.id })),
                error: null,
            };
        }
        if (op.filters.id) return { data: matches[0], error: null };
        return { data: matches, error: null };
    };

    const client = {
        from(table: string) {
            const op: Op = { table, kind: "select", filters: {} };
            const builder = {
                select: () => builder,
                order: () => builder,
                single: () => builder,
                eq: (column: string, value: unknown) => {
                    op.filters[column] = value;
                    return builder;
                },
                update: (payload: Record<string, unknown>) => {
                    op.kind = "update";
                    op.payload = payload;
                    return builder;
                },
                delete: () => {
                    op.kind = "delete";
                    return builder;
                },
                insert: (payload: Record<string, unknown>) => {
                    ops.push({ ...op, kind: "insert", payload });
                    return Promise.resolve({ error: null });
                },
                then: (
                    onOk: (v: unknown) => unknown,
                    onErr?: (e: unknown) => unknown,
                ) => {
                    ops.push(op);
                    return Promise.resolve(resolve(op)).then(onOk, onErr);
                },
            };
            return builder;
        },
    };
    const ctx = { getClient: () => client } as unknown as SupabaseContext;
    return { store: new SupabaseAccounts(ctx), ops };
}

describe("account snapshots (Supabase store)", () => {
    it("a backdated save never writes accounts.balance", async () => {
        const { store, ops } = fakeSupabase(seedSnapshots());
        await store.updateAccountBalance("acc", 150, undefined, "2026-10-15");
        const accountWrites = ops.filter(
            (o) => o.table === "accounts" && o.kind === "update",
        );
        expect(accountWrites).toEqual([]);
        expect(ops).toContainEqual(
            expect.objectContaining({
                table: "account_snapshots",
                kind: "insert",
                payload: expect.objectContaining({
                    balance: 150,
                    snapshot_date: "2026-10-15",
                }),
            }),
        );
    });

    it("a same-day save updates the row and inserts nothing", async () => {
        const { store, ops } = fakeSupabase(seedSnapshots());
        await store.updateAccountBalance("acc", 310, undefined, "2026-11-30");
        expect(ops.some((o) => o.kind === "insert")).toBe(false);
        expect(ops).toContainEqual(
            expect.objectContaining({
                table: "accounts",
                kind: "update",
                payload: expect.objectContaining({ balance: 310 }),
            }),
        );
    });

    it("deleting the newest snapshot syncs the live balance", async () => {
        const { store, ops } = fakeSupabase(seedSnapshots());
        await store.deleteAccountSnapshot("s3");
        expect(ops).toContainEqual(
            expect.objectContaining({
                table: "accounts",
                kind: "update",
                payload: { balance: 200 },
            }),
        );
    });

    it("editing an older snapshot leaves accounts alone", async () => {
        const { store, ops } = fakeSupabase(seedSnapshots());
        await store.updateAccountSnapshot("s1", { balance: 999 });
        expect(ops.some((o) => o.table === "accounts")).toBe(false);
    });
});
