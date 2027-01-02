/** Closing and reopening accounts and cards on both services (#512). */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountsStore as MockAccounts } from "../mock/accounts";
import { CardsStore as MockCards } from "../mock/cards";
import { MockContext } from "../mock/context";
import { AccountsStore as SupabaseAccounts } from "../supabase/accounts";
import { CardsStore as SupabaseCards } from "../supabase/cards";
import { columnSupport } from "../supabase/shared";
import type { SupabaseContext } from "../supabase/context";
import {
    calculateCardDebt,
    calculateMonthlyBalanceTrends,
} from "../../lib/financialFormulas";
import { computePool } from "../../lib/roadmap/pool";
import { poolHistory, realityCheck } from "../../lib/roadmap/reality";
import type {
    Account,
    AccountSnapshot,
    CreditCard,
    CreditCardStatement,
} from "../../types/finance";

const TODAY = "2026-12-05";
vi.mock("../../lib/dateUtils", async (original) => ({
    ...(await original<typeof import("../../lib/dateUtils")>()),
    getTodayDateString: () => "2026-12-05",
    getCurrentMonth: () => "2026-12",
}));

const account = (over: Partial<Account>): Account => ({
    id: "old",
    household_id: "h",
    owner_id: "m1",
    name: "Old Bank",
    type: "Cash",
    balance: 10000,
    currency: "SGD",
    is_joint: false,
    ...over,
});
const snap = (
    account_id: string,
    snapshot_date: string,
    balance: number,
): AccountSnapshot => ({
    id: `${account_id}-${snapshot_date}`,
    account_id,
    household_id: "h",
    balance,
    snapshot_date,
});

const seedAccounts = () => [
    account({}),
    account({ id: "new", name: "New Bank", balance: 5000 }),
];
const seedSnapshots = () => [
    snap("old", "2026-09-30", 8000),
    snap("new", "2026-09-30", 3000),
    snap("old", "2026-10-31", 9000),
    snap("new", "2026-10-31", 4000),
    snap("old", "2026-11-30", 10000),
    snap("new", "2026-11-30", 5000),
];

describe("closing an account (mock)", () => {
    let ctx: MockContext;
    let store: MockAccounts;

    beforeEach(() => {
        ctx = new MockContext();
        ctx.state.accounts = seedAccounts();
        ctx.state.accountSnapshots = seedSnapshots();
        store = new MockAccounts(ctx);
    });

    const find = (id: string) => ctx.state.accounts.find((a) => a.id === id)!;
    const on = (id: string, date = TODAY) =>
        ctx.state.accountSnapshots
            .filter((s) => s.account_id === id && s.snapshot_date === date)
            .map((s) => s.balance);

    /** Everything that reads past balances, as the pages compute it. */
    const figures = async () => {
        const accounts = await store.getAccounts("household");
        const snapshots = await store.getAllAccountSnapshots("household");
        const history = poolHistory(accounts, snapshots, []);
        return {
            trend: calculateMonthlyBalanceTrends(
                accounts,
                snapshots,
                6,
                "2026-12",
            ),
            pool: computePool(accounts, snapshots, [], TODAY),
            history,
            reality: realityCheck({
                history,
                expenses: [],
                planPerMonth: 2000,
            }),
        };
    };

    it("leaves past net worth, trends and the roadmap identical when the balance is moved", async () => {
        const before = await figures();
        expect(before.trend.map((p) => p.netWorth)).toEqual([
            11000, 13000, 15000, 15000,
        ]);
        expect(before.reality.grewPerMonth).toBe(2000);

        await store.closeAccount("old", { moveTo: "new" });
        expect(await figures()).toEqual(before);
    });

    it("leaves them identical when an empty account is closed", async () => {
        await store.updateAccountBalance("new", 15000, undefined, "2026-12-01");
        await store.updateAccountBalance("old", 0, undefined, "2026-12-01");
        const before = await figures();
        await store.closeAccount("old", { moveTo: null });
        expect(await figures()).toEqual(before);
    });

    it("only changes this month when the money was spent", async () => {
        const before = await figures();
        await store.closeAccount("old", { moveTo: null });
        const after = await figures();
        expect(after.trend.slice(0, -1)).toEqual(before.trend.slice(0, -1));
        expect(after.trend.at(-1)?.netWorth).toBe(5000);
        expect(after.pool).toMatchObject({ liquid: 5000, asOf: TODAY });
        expect(after.history.at(-1)).toMatchObject({
            date: TODAY,
            value: 5000,
        });
    });

    it("keeps the history that deleting would lose", async () => {
        const before = (await figures()).trend.map((p) => p.netWorth);
        await store.deleteAccount("old");
        const after = (await figures()).trend.map((p) => p.netWorth);
        expect(after).not.toEqual(before);
    });

    it("moves the balance with a snapshot on each side", async () => {
        const closed = await store.closeAccount("old", { moveTo: "new" });
        expect(closed).toMatchObject({ balance: 0, closed_at: TODAY });
        expect(find("new").balance).toBe(15000);
        expect(on("old")).toEqual([0]);
        expect(on("new")).toEqual([15000]);
        expect(find("new").closed_at ?? null).toBeNull();
    });

    it("adds to a balance already saved today, in the same row", async () => {
        await store.updateAccountBalance("new", 5100.1, undefined, TODAY);
        await store.updateAccountBalance("old", 0.2, undefined, TODAY);
        await store.closeAccount("old", { moveTo: "new" });
        expect(on("new")).toEqual([5100.3]);
        expect(on("old")).toEqual([0]);
        expect(find("new").balance).toBe(5100.3);
    });

    it("leaves the other account alone when nothing is left to move", async () => {
        await store.updateAccountBalance("old", 0, undefined, TODAY);
        const before = { ...find("new") };
        await store.closeAccount("old", { moveTo: "new" });
        expect(find("new")).toEqual(before);
        expect(on("new")).toEqual([]);
    });

    it.each([
        ["itself", "old", {}, "another open account"],
        ["a missing account", "gone", {}, "another open account"],
        ["a closed account", "new", { closed_at: TODAY }, "another open"],
        ["another household's", "new", { household_id: "h2" }, "another open"],
        ["another currency", "new", { currency: "USD" }, "same currency"],
    ])("saves nothing when the money can't go to %s", async (_, moveTo, over, message) => {
        Object.assign(find("new"), over);
        const before = JSON.stringify([
            ctx.state.accounts,
            ctx.state.accountSnapshots,
        ]);
        await expect(store.closeAccount("old", { moveTo })).rejects.toThrow(
            message,
        );
        expect(
            JSON.stringify([ctx.state.accounts, ctx.state.accountSnapshots]),
        ).toBe(before);
    });

    it("closes a joint account whoever owns it", async () => {
        find("old").is_joint = true;
        find("old").owner_id = "m2";
        await store.closeAccount("old", { moveTo: null });
        expect(find("old").closed_at).toBe(TODAY);
    });

    it("takes no new balance while closed, and can't lose its S$0", async () => {
        await store.closeAccount("old", { moveTo: null });
        await expect(store.closeAccount("old", { moveTo: null })).rejects.toThrow(
            "closed",
        );
        await expect(store.updateAccountBalance("old", 50)).rejects.toThrow(
            "closed",
        );
        await expect(
            store.bulkUpdateAccountBalances(
                [
                    { accountId: "new", balance: 1, newBalance: 1 },
                    { accountId: "old", balance: 50, newBalance: 50 },
                ],
                TODAY,
            ),
        ).rejects.toThrow("closed");
        expect(find("new").balance).toBe(5000);

        const last = ctx.state.accountSnapshots.find(
            (s) => s.account_id === "old" && s.snapshot_date === TODAY,
        )!;
        await expect(store.deleteAccountSnapshot(last.id)).rejects.toThrow(
            "closed",
        );
        await expect(
            store.updateAccountSnapshot(last.id, { balance: 9 }),
        ).rejects.toThrow("closed");
        // A mistake further back can still be corrected
        await store.updateAccountSnapshot("old-2026-09-30", { balance: 8100 });
        expect(find("old").balance).toBe(0);
    });

    it("reopens at S$0 with its history", async () => {
        await store.closeAccount("old", { moveTo: "new" });
        const reopened = await store.reopenAccount("old");
        expect(reopened).toMatchObject({ balance: 0, closed_at: null });
        expect(await store.getAccountSnapshots("old")).toHaveLength(4);
        await store.updateAccountBalance("old", 70);
        expect(find("old").balance).toBe(70);
    });
});

const card = { id: "c1", is_active: true } as CreditCard;

describe("closing a card (mock)", () => {
    it("keeps its unpaid bill and debt, and takes one more statement", async () => {
        const ctx = new MockContext();
        ctx.state.creditCards = [{ ...card }];
        ctx.state.creditCardStatements = [
            {
                id: "s1",
                card_id: "c1",
                household_id: "h",
                month: "2026-11",
                statement_amount: 300,
                due_date: "2026-12-20",
                is_paid: false,
            } as CreditCardStatement,
        ];
        const store = new MockCards(ctx);
        const debt = async () =>
            calculateCardDebt(await store.getCreditCardStatements(), "2026-12");

        expect(await store.closeCreditCard("c1")).toMatchObject({
            is_active: false,
            closed_at: TODAY,
        });
        expect(await debt()).toBe(300);

        await store.upsertCreditCardStatement({
            card_id: "c1",
            month: "2026-12",
            statement_amount: 50,
            due_date: "2027-01-20",
        });
        expect(await debt()).toBe(350);

        expect(await store.reopenCreditCard("c1")).toMatchObject({
            is_active: true,
            closed_at: null,
        });
    });
});

type Result = { data: unknown; error: unknown };

/** A client whose every query resolves to `result`; records what was sent. */
function supabase(result: Result) {
    const sent: { op: string; args: unknown[] }[] = [];
    const query: Record<string, unknown> = {};
    for (const op of ["select", "update", "eq", "limit", "single", "order"]) {
        query[op] = (...args: unknown[]) => {
            sent.push({ op, args });
            return query;
        };
    }
    query.then = (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) =>
        Promise.resolve(result).then(ok, fail);
    const rpc = vi.fn(async () => result);
    const ctx = {
        getClient: () => ({ from: () => query, rpc }),
    } as unknown as SupabaseContext;
    return {
        accounts: new SupabaseAccounts(ctx),
        cards: new SupabaseCards(ctx),
        rpc,
        sent,
    };
}

describe("closing on Supabase", () => {
    beforeEach(() => {
        columnSupport.closing = undefined;
    });

    it("is unsupported until the migration is applied", async () => {
        const { accounts, sent } = supabase({
            data: null,
            error: { code: "42703", message: "column does not exist" },
        });
        expect(await accounts.supportsClosing()).toBe(false);
        expect(await accounts.supportsClosing()).toBe(false);
        // Asked once per session
        expect(sent.filter((s) => s.op === "select")).toHaveLength(1);
    });

    it("is supported once the columns exist", async () => {
        const { accounts } = supabase({ data: [], error: null });
        expect(await accounts.supportsClosing()).toBe(true);
    });

    it("reports other errors instead of hiding Close for good", async () => {
        const { accounts } = supabase({
            data: null,
            error: { code: "500", message: "down" },
        });
        await expect(accounts.supportsClosing()).rejects.toBeTruthy();
        expect(columnSupport.closing).toBeUndefined();
    });

    it("closes and moves the balance in one call", async () => {
        const { accounts, rpc, sent } = supabase({
            data: account({ balance: 0, closed_at: TODAY }),
            error: null,
        });
        const closed = await accounts.closeAccount("old", { moveTo: "new" });
        expect(closed.closed_at).toBe(TODAY);
        expect(rpc.mock.calls).toEqual([
            [
                "close_account",
                { p_account_id: "old", p_move_to: "new", p_closed_on: TODAY },
            ],
        ]);
        expect(sent).toEqual([]);
    });

    it("words the function's errors, and passes on any other", async () => {
        const failing = (message: string) =>
            supabase({
                data: null,
                error: { code: "P0001", message },
            }).accounts.closeAccount("old", { moveTo: "new" });
        await expect(failing("move_target_currency")).rejects.toThrow(
            "same currency",
        );
        await expect(failing("down")).rejects.toMatchObject({
            message: "down",
        });
    });

    it("says an account is closed when a balance is saved to it", async () => {
        // The row comes back closed (S$0 or backdated), or the DB refuses it
        for (const result of [
            { data: account({ balance: 0, closed_at: TODAY }), error: null },
            { data: null, error: { code: "23514", message: "check" } },
        ]) {
            const { accounts } = supabase(result);
            vi.spyOn(accounts, "getAccountSnapshots").mockResolvedValue([]);
            await expect(
                accounts.updateAccountBalance("old", 50),
            ).rejects.toThrow("This account is closed.");
        }
    });

    it("sets and clears both card fields together", async () => {
        const { cards, sent } = supabase({ data: card, error: null });
        await cards.closeCreditCard("c1");
        await cards.reopenCreditCard("c1");
        expect(
            sent.filter((s) => s.op === "update").map((s) => s.args[0]),
        ).toEqual([
            { is_active: false, closed_at: TODAY },
            { is_active: true, closed_at: null },
        ]);
    });
});
