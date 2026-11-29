/** Supabase queries for the household's Bubby snack collection. */

import type { BubbySnack, BubbySnacksResult } from "../../types/finance";
import { isMissingRelationError } from "../../lib/supabaseErrors";
import type { SupabaseContext } from "./context";

interface BubbySnackRow {
    snack_id: string;
    week: string;
    earned_at: string | null;
    quests: string[] | null;
    earned_by: string | null;
}

function fromRow(row: BubbySnackRow): BubbySnack {
    const snack: BubbySnack = { id: row.snack_id, week: row.week };
    if (row.earned_at) snack.earnedAt = row.earned_at;
    if (row.quests?.length) snack.quests = row.quests;
    if (row.earned_by) snack.earnedBy = row.earned_by;
    return snack;
}

export class BubbyStore {
    constructor(private readonly ctx: SupabaseContext) {}

    async getBubbySnacks(): Promise<BubbySnacksResult> {
        if (this.ctx.bubbySnacksTableAvailable === false)
            return { available: false, snacks: [] };
        const { data, error } = await this.ctx
            .getClient()
            .from("bubby_snacks")
            .select("snack_id, week, earned_at, quests, earned_by")
            .order("created_at", { ascending: true });
        if (error) {
            if (isMissingRelationError(error)) {
                this.ctx.bubbySnacksTableAvailable = false;
                return { available: false, snacks: [] };
            }
            throw error;
        }
        this.ctx.bubbySnacksTableAvailable = true;
        return {
            available: true,
            snacks: ((data ?? []) as BubbySnackRow[]).map(fromRow),
        };
    }

    async addBubbySnacks(snacks: BubbySnack[]): Promise<boolean> {
        if (this.ctx.bubbySnacksTableAvailable === false) return false;
        if (snacks.length === 0) return true;
        const householdId = await this.ctx.getHouseholdId();
        const { error } = await this.ctx
            .getClient()
            .from("bubby_snacks")
            .upsert(
                snacks.map((s) => ({
                    household_id: householdId,
                    snack_id: s.id,
                    week: s.week,
                    earned_at: s.earnedAt ?? null,
                    quests: s.quests ?? [],
                    earned_by: s.earnedBy ?? null,
                })),
                { onConflict: "household_id,week", ignoreDuplicates: true },
            );
        if (error) {
            if (isMissingRelationError(error)) {
                this.ctx.bubbySnacksTableAvailable = false;
                return false;
            }
            throw error;
        }
        this.ctx.bubbySnacksTableAvailable = true;
        return true;
    }
}
