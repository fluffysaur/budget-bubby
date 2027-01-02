/** Sorting your half against Supabase, before and after the migration (#514). */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseFinanceServiceImpl } from "../src/services/supabaseFinanceService";
import { resetCategoryGroupColumnSupport } from "../src/services/supabaseFinanceService";

const id = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [HH, ME, PARTNER, HOBBIES, FUN, SPEND] = [1, 2, 3, 4, 5, 6].map(id);

type Result = { data: unknown; error: unknown };

/** Records the calls made on each query, and answers with `result`. */
function fakeClient(result: Result = { data: [], error: null }) {
    const calls: unknown[][] = [];
    const query: Record<string, unknown> = {
        then: (resolve: (r: Result) => unknown) =>
            Promise.resolve(result).then(resolve),
    };
    for (const method of [
        "select", "insert", "update", "upsert", "delete", "eq", "neq", "is",
        "in", "gte", "order", "range", "single",
    ]) {
        query[method] = (...args: unknown[]) => {
            calls.push([method, ...args]);
            return query;
        };
    }
    const from = vi.fn((table: string) => {
        calls.push(["from", table]);
        return query;
    });
    const rpc = vi.fn(async (_name: string, _args: unknown) => result);
    const client = { from, rpc } as unknown as SupabaseClient;
    return { service: new SupabaseFinanceServiceImpl(client), calls, from, rpc };
}

afterEach(() => resetCategoryGroupColumnSupport());

describe("halves waiting", () => {
    const filter = { member_id: ME, since: "2026-11-10T00:00:00+00:00", category_ids: [HOBBIES] };

    it("asks only for what may need sorting, in any month", async () => {
        const { service, calls } = fakeClient({ data: [{ id: SPEND }], error: null });
        expect(await service.getUnsortedHalves(filter)).toEqual([{ id: SPEND }]);
        for (const call of [
            ["eq", "is_shared", true],
            ["neq", "payer_id", ME],
            ["is", "goal_id", null],
            ["is", "partner_category_id", null],
            ["in", "category_id", [HOBBIES]],
            ["gte", "created_at", filter.since],
        ]) {
            expect(calls).toContainEqual(call);
        }
        expect(calls.filter(([, column]) => column === "date")).toEqual([
            ["order", "date", { ascending: false }],
        ]);
    });

    it("asks for nothing when I have every category", async () => {
        const { service, from } = fakeClient();
        expect(
            await service.getUnsortedHalves({ ...filter, category_ids: [] }),
        ).toEqual([]);
        expect(from).not.toHaveBeenCalled();
    });
});

describe("sorting", () => {
    const half = { expense_id: SPEND, member_id: ME, category_id: FUN };

    it("sends the category alone, through the function that checks it", async () => {
        const { service, rpc, from } = fakeClient({ data: { id: SPEND }, error: null });
        expect(await service.sortSharedHalf(half)).toEqual({ id: SPEND });
        expect(rpc).toHaveBeenCalledWith("sort_shared_half", {
            p_expense_id: SPEND,
            p_member_id: ME,
            p_category_id: FUN,
        });
        await service.sortSharedHalf({ ...half, category_id: null });
        expect(rpc).toHaveBeenLastCalledWith(
            "sort_shared_half",
            expect.objectContaining({ p_category_id: null }),
        );
        expect(from).not.toHaveBeenCalled();
    });

    it("puts a refusal in words and passes other errors on", async () => {
        await expect(
            fakeClient({
                data: null,
                error: { code: "P0001", message: "no_half_to_sort" },
            }).service.sortSharedHalf(half),
        ).rejects.toMatchObject({ problem: "no_half_to_sort" });
        const network = { code: "", message: "Failed to fetch" };
        await expect(
            fakeClient({ data: null, error: network }).service.sortSharedHalf(half),
        ).rejects.toBe(network);
    });
});

describe("remembered choices", () => {
    const rule = { member_id: ME, source_category_id: HOBBIES, category_id: FUN };

    it("are none before the migration", async () => {
        const { service } = fakeClient({
            data: null,
            error: { code: "PGRST205", message: "table not found" },
        });
        expect(await service.getSharedCategoryRules(ME)).toEqual([]);
    });

    it("are set, listed and cleared for one member", async () => {
        const set = fakeClient({ data: [SPEND], error: null });
        expect(await set.service.setSharedCategoryRule(rule)).toEqual([SPEND]);
        expect(set.rpc).toHaveBeenCalledWith("set_shared_category_rule", {
            p_member_id: ME,
            p_source_category_id: HOBBIES,
            p_category_id: FUN,
        });

        const { service, calls } = fakeClient({ data: [rule], error: null });
        expect(await service.getSharedCategoryRules(ME)).toEqual([rule]);
        await service.deleteSharedCategoryRule(rule);
        expect(calls.slice(-4)).toEqual([
            ["from", "shared_category_rules"],
            ["delete"],
            ["eq", "member_id", ME],
            ["eq", "source_category_id", HOBBIES],
        ]);
    });
});

describe("adding and editing spends", () => {
    it("never sends the column only the database writes", async () => {
        const { service, calls } = fakeClient({ data: [{ id: SPEND }], error: null });
        await service.addExpense({
            household_id: HH,
            payer_id: PARTNER,
            category_id: HOBBIES,
            date: "2026-11-15",
            item: "Demo",
            amount: 10,
            is_shared: true,
        });
        await service.updateExpense(SPEND, { item: "Renamed" });
        const sent = calls.filter(([m]) => m === "insert" || m === "update");
        expect(sent.length).toBeGreaterThanOrEqual(2);
        for (const [, payload] of sent) {
            expect(payload).not.toHaveProperty("partner_category_origin");
        }
        expect(sent.at(-1)).toEqual(["update", { item: "Renamed" }]);
    });
});
