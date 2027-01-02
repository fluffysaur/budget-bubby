/** Linking against Supabase, before and after the migration (#508). */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecurringStore } from "../src/services/supabase/recurring";
import { columnSupport } from "../src/services/supabase/shared";
import type { SupabaseContext } from "../src/services/supabase/context";
import { toConfirmPayload } from "../src/services/inbox/supabaseInboxStore";
import type { CreateExpenseInput } from "../src/types/finance";

type Result = { data: unknown; error: unknown };

function storeWith(results: { items: Result; probe: Result; linked?: Result }) {
    const selects: string[] = [];
    const from = vi.fn((table: string) => {
        let result: Result = results.items;
        const query: Record<string, unknown> = {};
        query.select = vi.fn((columns: string) => {
            selects.push(`${table}:${columns}`);
            if (table === "expenses") {
                result =
                    columns === "recurring_item_id"
                        ? results.probe
                        : (results.linked ?? { data: [], error: null });
            }
            return query;
        });
        for (const m of ["limit", "not", "order", "range"]) {
            query[m] = vi.fn(() => query);
        }
        query.then = (
            resolve: (v: unknown) => unknown,
            reject: (e: unknown) => unknown,
        ) => Promise.resolve(result).then(resolve, reject);
        return query;
    });
    const store = new RecurringStore(
        {
            getClient: () => ({ from }),
            readArchiveTable: async () => [],
        } as unknown as SupabaseContext,
        () => ({}) as never,
    );
    return { store, selects };
}

const item = { id: "r1", type: "subscription", frequency: "monthly" };
const missing = {
    data: null,
    error: { code: "42703", message: "column does not exist" },
};

describe("recurring links on Supabase", () => {
    beforeEach(() => {
        columnSupport.expenseRecurringLink = undefined;
    });

    it("works without links until the migration is applied", async () => {
        const { store, selects } = storeWith({
            items: { data: [item], error: null },
            probe: missing,
        });
        expect(await store.supportsSpendLinks()).toBe(false);
        const [loaded] = await store.getRecurringItems();
        expect(loaded.id).toBe("r1");
        expect(loaded.payments ?? []).toEqual([]);
        // Asked once, and never for the missing columns
        expect(selects.filter((s) => s.startsWith("expenses"))).toEqual([
            "expenses:recurring_item_id",
        ]);
    });

    it("attaches linked spends once the columns exist", async () => {
        const { store } = storeWith({
            items: { data: [item], error: null },
            probe: { data: [], error: null },
            linked: {
                data: [
                    {
                        id: "e1",
                        date: "2026-10-15",
                        amount: 23,
                        goal_id: null,
                        recurring_item_id: "r1",
                        recurring_due_on: "2026-10-15",
                    },
                ],
                error: null,
            },
        });
        expect(await store.supportsSpendLinks()).toBe(true);
        const [loaded] = await store.getRecurringItems();
        expect(loaded.payments).toHaveLength(1);
        expect(loaded.payments?.[0]).toMatchObject({
            expense_id: "e1",
            due_on: "2026-10-15",
        });
    });

    it("reports other errors instead of hiding links for good", async () => {
        const { store } = storeWith({
            items: { data: [item], error: null },
            probe: { data: null, error: { code: "500", message: "down" } },
        });
        await expect(store.supportsSpendLinks()).rejects.toBeTruthy();
        expect(columnSupport.expenseRecurringLink).toBeUndefined();
    });

    it("sends link fields from Sort only when there's a link", () => {
        const input = {
            item: "Plan",
            amount: 23,
            date: "2026-10-15",
            is_shared: false,
        } as CreateExpenseInput;
        expect(toConfirmPayload(input)).not.toHaveProperty("recurring_item_id");
        expect(
            toConfirmPayload({
                ...input,
                recurring_item_id: "r1",
                recurring_due_on: "2026-10-15",
            }),
        ).toMatchObject({
            recurring_item_id: "r1",
            recurring_due_on: "2026-10-15",
        });
    });
});
