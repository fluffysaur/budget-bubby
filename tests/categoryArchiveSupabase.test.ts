/** Archiving against Supabase, before and after the migration (#513). */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseFinanceServiceImpl } from "../src/services/supabaseFinanceService";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const HH = id(1);
const ME = id(2);
const FUN = id(3);
const BUFFER = id(4);
const PROFILE = id(5);
const [NOV, DEC] = [id(6), id(7)];

type Row = Record<string, unknown>;
const missing = { code: "PGRST205", message: "table not found" };

/** An in-memory stand-in for the tables and RPCs these calls touch. */
function fakeDb(tables: Record<string, Row[] | typeof missing>) {
    const rpc = vi.fn(
        async (_name: string, _args?: Row): Promise<unknown> => ({
            data: null,
            error: null,
        }),
    );
    const from = vi.fn((table: string) => {
        const source = tables[table] ?? [];
        const filters: ((r: Row) => boolean)[] = [];
        let action: (() => unknown) | null = null;
        let single = false;
        const query: Record<string, unknown> = {};
        const chain = (fn?: (...args: never[]) => void) =>
            vi.fn((...args: never[]) => {
                fn?.(...args);
                return query;
            });
        const matching = () =>
            (source as Row[]).filter((r) => filters.every((f) => f(r)));
        for (const m of ["select", "order", "limit", "range", "not"]) {
            query[m] = chain();
        }
        query.eq = chain((col: string, v: unknown) =>
            filters.push((r) => r[col] === v),
        );
        query.gte = chain((col: string, v: string) =>
            filters.push((r) => String(r[col]) >= v),
        );
        query.lt = chain((col: string, v: string) =>
            filters.push((r) => String(r[col]) < v),
        );
        query.maybeSingle = chain(() => (single = true));
        query.single = query.maybeSingle;
        const write = (rows: Row | Row[]) => {
            action = () => {
                const added = [rows].flat();
                (source as Row[]).push(...added);
                return added;
            };
        };
        query.insert = chain(write);
        query.upsert = chain((rows: Row | Row[]) => {
            action = () => [rows].flat();
        });
        query.update = chain((updates: Row) => {
            action = () => {
                for (const r of matching()) Object.assign(r, updates);
            };
        });
        query.delete = chain(() => {
            action = () => {
                const gone = new Set(matching());
                tables[table] = (source as Row[]).filter((r) => !gone.has(r));
            };
        });
        query.then = (resolve: (v: unknown) => unknown) => {
            if (!Array.isArray(source)) {
                return Promise.resolve({ data: null, error: source }).then(
                    resolve,
                );
            }
            const rows = (action ? action() : matching()) as Row[] | undefined;
            return Promise.resolve({
                data: single ? (rows?.[0] ?? null) : (rows ?? null),
                error: null,
            }).then(resolve);
        };
        return query;
    });
    const client = { from, rpc } as unknown as SupabaseClient;
    return { service: new SupabaseFinanceServiceImpl(client), rpc, from, tables };
}

const categories = () => [
    { id: FUN, household_id: HH, member_id: null, name: "Fun", group: "spendable" },
    { id: BUFFER, household_id: HH, member_id: null, name: "Buffer", group: "spendable" },
];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-15T04:00:00Z"));
});
afterEach(() => {
    vi.useRealTimers();
});

describe("before the migration", () => {
    const old = () =>
        fakeDb({
            categories: categories(),
            category_archives: missing,
            recurring_past_categories: missing,
            recurring_items: [
                { id: id(8), type: "subscription", category_id: FUN },
            ],
        });

    it("loads everything as today and says archiving isn't there", async () => {
        const { service, from } = old();
        expect(await service.supportsCategoryArchives()).toBe(false);
        expect(
            (await service.getCategories()).map((c) => c.archives),
        ).toEqual([[], []]);
        const [item] = await service.getRecurringItems();
        expect(item.past_categories).toEqual([]);
        expect(await service.getUnusedCategoryIds()).toEqual([]);
        // Asked once, not on every load
        expect(
            from.mock.calls.filter(([t]) => t === "category_archives"),
        ).toHaveLength(1);
        expect(from).not.toHaveBeenCalledWith("recurring_past_categories");
    });

    it("deletes directly", async () => {
        const { service, rpc, tables } = old();
        await service.deleteCategory(FUN);
        expect(rpc).not.toHaveBeenCalled();
        expect(tables.categories).toHaveLength(1);
    });
});

describe("after the migration", () => {
    const current = (extra: Record<string, Row[]> = {}) =>
        fakeDb({
            categories: categories(),
            category_archives: [],
            recurring_past_categories: [],
            ...extra,
        });

    it("attaches archives and past categories", async () => {
        const { service } = current({
            category_archives: [
                {
                    category_id: FUN,
                    member_id: ME,
                    from_month: "2026-12",
                    restored_month: null,
                    percentage: "0.20000000",
                },
            ],
            recurring_items: [
                { id: id(8), type: "subscription", category_id: BUFFER },
            ],
            recurring_past_categories: [
                {
                    recurring_item_id: id(8),
                    category_id: FUN,
                    before_month: "2026-12",
                },
            ],
        });
        expect(await service.supportsCategoryArchives()).toBe(true);
        const [fun, buffer] = await service.getCategories();
        expect(fun.archives).toEqual([
            expect.objectContaining({ from_month: "2026-12", percentage: 0.2 }),
        ]);
        expect(buffer.archives).toEqual([]);
        expect((await service.getRecurringItems())[0].past_categories).toEqual([
            { category_id: FUN, before_month: "2026-12" },
        ]);
    });

    it("archives, restores, lists and deletes through the functions", async () => {
        const { service, rpc } = current();
        rpc.mockResolvedValueOnce({
            data: {
                category_id: FUN,
                member_id: ME,
                from_month: "2026-11",
                restored_month: null,
                percentage: "0.2",
            },
            error: null,
        });
        const archive = await service.archiveCategory({
            category_id: FUN,
            member_id: ME,
            replacement_category_id: BUFFER,
        });
        expect(archive.percentage).toBe(0.2);
        expect(rpc).toHaveBeenLastCalledWith("archive_category", {
            p_category_id: FUN,
            p_member_id: ME,
            p_replacement_id: BUFFER,
        });

        await service.restoreCategory({ category_id: FUN, member_id: ME });
        expect(rpc).toHaveBeenLastCalledWith("restore_category", {
            p_category_id: FUN,
            p_member_id: ME,
        });

        rpc.mockResolvedValueOnce({ data: [FUN], error: null });
        expect(await service.getUnusedCategoryIds()).toEqual([FUN]);

        await service.deleteCategory(FUN);
        expect(rpc).toHaveBeenLastCalledWith("delete_unused_category", {
            p_category_id: FUN,
        });
    });

    it("puts refusals in words, and passes other errors on", async () => {
        const { service, rpc } = current();
        const refuse = (message: string) =>
            rpc.mockResolvedValueOnce({ data: null, error: { message } });

        refuse("replacement_required");
        await expect(
            service.archiveCategory({ category_id: FUN, member_id: ME }),
        ).rejects.toThrow("Pick a category for your recurring items first.");
        refuse("category_in_use");
        await expect(service.deleteCategory(FUN)).rejects.toThrow(
            "This category was used before, so it can't be deleted.",
        );
        refuse("timeout");
        await expect(service.deleteCategory(FUN)).rejects.toMatchObject({
            message: "timeout",
        });
    });

    it("keeps this month's row when the plan is saved after a next-month archive", async () => {
        const month = (budgetId: string, m: string) => ({
            id: budgetId,
            household_id: HH,
            owner_id: ME,
            month: m,
            gross_salary: 5000,
            cpf_deduction: 1000,
            after_deductions: 4000,
            is_locked: false,
        });
        const row = (budgetId: string, categoryId: string, share: number) => ({
            id: `${budgetId}-${categoryId}`,
            monthly_budget_id: budgetId,
            category_id: categoryId,
            percentage: share,
            allocated_amount: 4000 * share,
        });
        const { service, tables } = current({
            households: [{ id: HH }],
            category_archives: [
                {
                    category_id: FUN,
                    member_id: ME,
                    from_month: "2026-12",
                    restored_month: null,
                    percentage: 0.2,
                },
            ],
            base_budget_profiles: [
                { id: PROFILE, household_id: HH, owner_id: ME },
            ],
            monthly_budgets: [month(NOV, "2026-11"), month(DEC, "2026-12")],
            monthly_budget_categories: [
                row(NOV, FUN, 0.2),
                row(NOV, BUFFER, 0.8),
                row(DEC, BUFFER, 1),
            ],
        });
        await service.updateBaseProfile(
            {
                id: PROFILE,
                household_id: HH,
                owner_id: ME,
                gross_salary: 5000,
                cpf_employee_rate: 0.2,
                tithing_enabled: false,
            },
            [
                {
                    id: id(9),
                    profile_id: PROFILE,
                    category_id: BUFFER,
                    target_percentage: 1,
                },
            ],
        );
        const saved = (budgetId: string) =>
            Object.fromEntries(
                (tables.monthly_budget_categories as Row[])
                    .filter((r) => r.monthly_budget_id === budgetId)
                    .map((r) => [r.category_id, r.allocated_amount]),
            );
        expect(saved(NOV)).toEqual({ [FUN]: 800, [BUFFER]: 3200 });
        expect(saved(DEC)).toEqual({ [BUFFER]: 4000 });
    });
});
