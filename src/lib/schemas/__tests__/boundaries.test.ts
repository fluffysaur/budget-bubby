/**
 * Boundary schemas: bulk-add rows, localStorage stores and edge function bodies.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { makeBulkRowSchema } from "../bulkAdd";
import { toFieldErrors } from "../issues";
import {
    bubbyStoreSchema,
    notificationLogSchema,
    notificationPrefsCacheSchema,
    onboardingStoreSchema,
    stringRecordSchema,
    stringsOnlySchema,
} from "../stores";
import { captureBodySchema, sendRemindersBodySchema } from "../capture";
import {
    enqueueMutation,
    getPendingMutations,
    clearPendingMutations,
    type MutationType,
} from "../../../services/offlineSyncQueue";

describe("makeBulkRowSchema", () => {
    const schema = makeBulkRowSchema({
        parseAmount: (raw) => Number(raw) || 0,
        rateFor: (c) => (c === "JPY" ? 110 : undefined),
    });
    const row = {
        amount: "5",
        item: "Coffee",
        categoryId: "c1",
        goalId: null,
        currency: "SGD",
    };

    it("passes a complete row", () => {
        expect(schema.safeParse(row).success).toBe(true);
        expect(schema.safeParse({ ...row, currency: "JPY" }).success).toBe(
            true,
        );
    });

    it("reports every field at once", () => {
        const result = schema.safeParse({
            amount: "",
            item: "",
            categoryId: "",
            goalId: null,
            currency: "XYZ",
        });
        if (result.success) throw new Error("expected failure");
        expect(toFieldErrors(result.error)).toEqual({
            amount: "Add amount",
            item: "Add description",
            category: "Pick category",
            rate: "Set rate",
        });
    });

    it("a goal stands in for a category", () => {
        expect(
            schema.safeParse({ ...row, categoryId: "", goalId: "g1" }).success,
        ).toBe(true);
    });
});

describe("store schemas", () => {
    it("drops one bad field, keeps the rest and unknown keys", () => {
        const store = bubbyStoreSchema.parse({
            celebrated: ["a"],
            lastGreetingAt: "yesterday",
            futureField: 1,
        });
        expect(store).toEqual({ celebrated: ["a"], futureField: 1 });
    });

    it("onboarding ignores bad task lists", () => {
        expect(
            onboardingStoreSchema.parse({ seen: true, completedTasks: ["x"] }),
        ).toEqual({ seen: true });
    });

    it("filters non-strings", () => {
        expect(stringsOnlySchema.parse(["a", 1, null, "b"])).toEqual([
            "a",
            "b",
        ]);
        expect(stringRecordSchema.parse({ a: "1", b: 2 })).toEqual({ a: "1" });
        expect(stringRecordSchema.safeParse([1]).success).toBe(false);
    });

    it("notification prefs keep only valid, defined fields", () => {
        expect(
            notificationPrefsCacheSchema.parse({
                push_enabled: true,
                budget_warning_pct: "80",
            }),
        ).toEqual({ push_enabled: true });
    });

    it("notification log drops malformed entries", () => {
        expect(
            notificationLogSchema.parse({
                ok: { reminder_key: "ok", type: "cc" },
                bad: { reminder_key: 1 },
            }),
        ).toEqual({ ok: { reminder_key: "ok", type: "cc" } });
    });
});

describe("offline queue round trip", () => {
    beforeEach(() => {
        localStorage.clear();
        clearPendingMutations();
    });

    const payloads: Record<MutationType, unknown> = {
        addExpense: { optimisticId: "a1", input: { item: "Lunch" } },
        updateExpense: { id: "e2", updates: { item: "Dinner" } },
        deleteExpense: { id: "e3" },
        bulkAddExpenses: { inputs: [{ item: "One" }] },
        recordDailyCheckin: { memberId: "m1", type: "no_spend" },
        confirmInboxItem: { id: "i1", input: {} },
        resolveInboxItem: { id: "i2", status: "ignored" },
        sortSharedHalf: { expense_id: "e4", category_id: "c1" },
        setSharedCategoryRule: { source_category_id: "c2", category_id: "c1" },
        deleteSharedCategoryRule: { source_category_id: "c2" },
    };

    it("keeps every queued mutation type after a reload", () => {
        for (const [type, payload] of Object.entries(payloads)) {
            enqueueMutation(type as MutationType, payload);
        }
        const reloaded = getPendingMutations();
        expect(reloaded.map((m) => m.type).sort()).toEqual(
            Object.keys(payloads).sort(),
        );
        for (const m of reloaded) expect(m.payload).toEqual(payloads[m.type]);
    });

    it("drops only malformed entries", () => {
        enqueueMutation("deleteExpense", { id: "e9" });
        const stored = JSON.parse(
            localStorage.getItem("budget_bubby_offline_outbox_v1") ?? "[]",
        );
        localStorage.setItem(
            "budget_bubby_offline_outbox_v1",
            JSON.stringify([...stored, { type: "nope" }, 42]),
        );
        expect(getPendingMutations().map((m) => m.type)).toEqual([
            "deleteExpense",
        ]);
    });
});

describe("edge function bodies", () => {
    it("capture reads bad optional text as absent", () => {
        const body = captureBodySchema.parse({
            raw_text: "  Paid $5 ",
            title: 7,
            currency: 12,
            amount: "abc",
        });
        expect(body).toMatchObject({
            raw_text: "Paid $5",
            title: "",
            sender: "",
            currency: null,
            amount: "abc",
        });
    });

    it("send-reminders only dry-runs on an explicit true", () => {
        expect(sendRemindersBodySchema.parse({ dryRun: true })).toEqual({
            dryRun: true,
        });
        expect(sendRemindersBodySchema.parse({ dryRun: "true" })).toEqual({
            dryRun: false,
        });
        expect(sendRemindersBodySchema.parse(null)).toEqual({ dryRun: false });
    });
});
