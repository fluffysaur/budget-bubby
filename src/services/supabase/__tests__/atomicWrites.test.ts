import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseContext } from "../context";
import { MilesStore } from "../miles";
import { PiggyStore } from "../piggy";

describe("Atomic Supabase RPC stores", () => {
    it("MilesStore.logMilesTransfer delegates to log_miles_transfer_atomic RPC", async () => {
        const rpc = vi.fn().mockResolvedValue({
            data: {
                id: "tr-1",
                household_id: "hh-1",
                source_pool_id: "pool-src",
                target_pool_id: "pool-dst",
                target_airline: "SQ",
                points_spent: "2500",
                miles_received: "1000",
                fee_sgd: "27",
                transferred_at: "2026-12-16",
                notes: "Flight redemption",
                created_at: "2026-12-16T00:00:00Z",
            },
            error: null,
        });
        const ctx = new SupabaseContext({ rpc } as unknown as SupabaseClient);
        const store = new MilesStore(ctx);

        const result = await store.logMilesTransfer({
            household_id: "hh-1",
            source_pool_id: "pool-src",
            target_airline: "SQ",
            points_spent: 2500,
            miles_received: 1000,
            fee_sgd: 27,
            transferred_at: "2026-12-16",
            notes: "Flight redemption",
            create_target_pool: true,
        });

        expect(rpc).toHaveBeenCalledWith(
            "log_miles_transfer_atomic",
            expect.objectContaining({
                p_source_pool_id: "pool-src",
                p_target_airline: "SQ",
                p_points_spent: 2500,
                p_miles_received: 1000,
                p_create_target_pool: true,
                p_fee_sgd: 27,
            }),
        );
        expect(result.points_spent).toBe(2500);
        expect(result.miles_received).toBe(1000);
        expect(result.target_pool_id).toBe("pool-dst");
    });

    it("MilesStore.logMilesTransfer surfaces non-missing-relation RPC errors", async () => {
        const rpc = vi.fn().mockResolvedValue({
            data: null,
            error: {
                code: "22023",
                message: "Insufficient points in source pool",
            },
        });
        const ctx = new SupabaseContext({ rpc } as unknown as SupabaseClient);
        const store = new MilesStore(ctx);

        await expect(
            store.logMilesTransfer({
                household_id: "hh-1",
                source_pool_id: "pool-src",
                target_airline: "SQ",
                points_spent: 99999,
                miles_received: 1000,
                fee_sgd: 0,
            }),
        ).rejects.toMatchObject({
            code: "22023",
        });
    });

    it("PiggyStore.smashPiggyBank delegates to smash_piggy_bank_atomic RPC", async () => {
        const rpc = vi.fn().mockResolvedValue({
            data: {
                piggy: {
                    id: "piggy-1",
                    household_id: "hh-1",
                    owner_id: "mem-1",
                    name: "Matcha Jar",
                    target_amount: "200",
                    smashed_at: "2026-12-16T01:00:00Z",
                    smashed_by: "mem-1",
                    created_at: "2026-12-01T00:00:00Z",
                },
                goal: {
                    id: "goal-1",
                    household_id: "hh-1",
                    owner_id: "mem-1",
                    title: "Matcha Jar",
                    target_amount: 85,
                    target_date: "2026-12-16",
                    emoji: "🐷",
                    status: "on_track",
                    created_at: "2026-12-16T01:00:00Z",
                },
            },
            error: null,
        });
        const ctx = new SupabaseContext({ rpc } as unknown as SupabaseClient);
        const store = new PiggyStore(ctx);

        const res = await store.smashPiggyBank("piggy-1", "mem-1");

        expect(rpc).toHaveBeenCalledWith("smash_piggy_bank_atomic", {
            p_piggy_id: "piggy-1",
            p_smashed_by: "mem-1",
            p_target_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        });
        expect(res.piggy.target_amount).toBe(200);
        expect(res.piggy.smashed_at).toBe("2026-12-16T01:00:00Z");
        expect(res.goal?.id).toBe("goal-1");
        expect(res.goal?.target_amount).toBe(85);
    });

    it("PiggyStore.smashPiggyBank surfaces double-smash RPC errors without falling back", async () => {
        const rpc = vi.fn().mockResolvedValue({
            data: null,
            error: {
                code: "22023",
                message: "Piggy bank is already smashed",
            },
        });
        const ctx = new SupabaseContext({ rpc } as unknown as SupabaseClient);
        const store = new PiggyStore(ctx);

        await expect(
            store.smashPiggyBank("piggy-1", "mem-1"),
        ).rejects.toMatchObject({
            code: "22023",
        });
    });

    it("PiggyStore.smashPiggyBank falls back cleanly when RPC is missing (unapplied migration)", async () => {
        const rpc = vi.fn().mockResolvedValue({
            data: null,
            error: {
                code: "PGRST202",
                message:
                    "Could not find the function public.smash_piggy_bank_atomic",
            },
        });
        const from = vi.fn((table: string) => {
            if (table === "piggy_banks") {
                return {
                    select: () => ({
                        eq: () => ({
                            single: async () => ({
                                data: {
                                    id: "piggy-1",
                                    household_id: "hh-1",
                                    owner_id: null,
                                    name: "Empty Jar",
                                    target_amount: 100,
                                    smashed_at: null,
                                    smashed_by: null,
                                    created_at: "2026-12-01T00:00:00Z",
                                },
                                error: null,
                            }),
                        }),
                    }),
                    update: () => ({
                        eq: () => ({
                            select: () => ({
                                single: async () => ({
                                    data: {
                                        id: "piggy-1",
                                        household_id: "hh-1",
                                        owner_id: null,
                                        name: "Empty Jar",
                                        target_amount: 100,
                                        smashed_at: "2026-12-16T01:00:00Z",
                                        smashed_by: "mem-1",
                                        created_at: "2026-12-01T00:00:00Z",
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                };
            }
            return {
                select: () => ({
                    eq: async () => ({ data: [], error: null }),
                }),
            };
        });
        const ctx = new SupabaseContext({
            rpc,
            from,
        } as unknown as SupabaseClient);
        const store = new PiggyStore(ctx);

        const res = await store.smashPiggyBank("piggy-1", "mem-1");
        expect(res.piggy.smashed_at).toBe("2026-12-16T01:00:00Z");
        expect(res.goal).toBeNull();
    });
});
