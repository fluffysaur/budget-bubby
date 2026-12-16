/** Supabase store for Piggy Bank savings jars and coin drops. */

import type {
    AddPiggyCoinInput,
    CreatePiggyBankInput,
    PiggyBank,
    PiggyBanksResult,
    PiggyCoin,
    SavingsGoal,
    SmashPiggyResult,
    UpdatePiggyBankInput,
} from "../../types/finance";
import { isMissingRelationError } from "../../lib/supabaseErrors";
import { getTodayDateString } from "../../lib/dateUtils";
import { normalizeGoalStatus } from "../../lib/financialFormulas";
import { piggyTotal } from "../../lib/piggyBank";
import { isValidUuid } from "../../lib/uuid";
import type { StorePeers, SupabaseContext } from "./context";

interface PiggyBankRow {
    id: string;
    household_id: string;
    owner_id: string | null;
    name: string;
    target_amount: number | string;
    smashed_at: string | null;
    smashed_by: string | null;
    created_at: string;
}

interface PiggyCoinRow {
    id: string;
    household_id: string;
    piggy_id: string;
    member_id: string | null;
    expense_id?: string | null;
    amount: number | string;
    note: string | null;
    created_at: string;
}

function mapPiggyRow(row: PiggyBankRow): PiggyBank {
    return {
        id: row.id,
        household_id: row.household_id,
        owner_id: row.owner_id,
        name: row.name,
        target_amount: Number(row.target_amount) || 0,
        smashed_at: row.smashed_at,
        smashed_by: row.smashed_by,
        created_at: row.created_at,
    };
}

function mapCoinRow(row: PiggyCoinRow): PiggyCoin {
    return {
        id: row.id,
        household_id: row.household_id,
        piggy_id: row.piggy_id,
        member_id: row.member_id,
        expense_id: row.expense_id ?? null,
        amount: Number(row.amount) || 0,
        note: row.note,
        created_at: row.created_at,
    };
}

export class PiggyStore {
    constructor(
        private readonly ctx: SupabaseContext,
        private readonly peers?: () => StorePeers,
    ) {}

    async getPiggyBanks(): Promise<PiggyBanksResult> {
        if (this.ctx.piggyTablesAvailable === false) {
            return { piggies: [], coins: [], tableUnavailable: true };
        }
        const client = this.ctx.getClient();
        const [piggiesRes, coinsRes] = await Promise.all([
            client
                .from("piggy_banks")
                .select("*")
                .order("created_at", { ascending: false }),
            client
                .from("piggy_coins")
                .select("*")
                .order("created_at", { ascending: false }),
        ]);

        if (piggiesRes.error) {
            if (isMissingRelationError(piggiesRes.error)) {
                this.ctx.piggyTablesAvailable = false;
                return { piggies: [], coins: [], tableUnavailable: true };
            }
            throw piggiesRes.error;
        }
        if (coinsRes.error) {
            if (isMissingRelationError(coinsRes.error)) {
                this.ctx.piggyTablesAvailable = false;
                return { piggies: [], coins: [], tableUnavailable: true };
            }
            throw coinsRes.error;
        }

        this.ctx.piggyTablesAvailable = true;
        return {
            piggies: ((piggiesRes.data ?? []) as PiggyBankRow[]).map(
                mapPiggyRow,
            ),
            coins: ((coinsRes.data ?? []) as PiggyCoinRow[]).map(mapCoinRow),
        };
    }

    async createPiggyBank(input: CreatePiggyBankInput): Promise<PiggyBank> {
        const client = this.ctx.getClient();
        const householdId = isValidUuid(input.household_id)
            ? input.household_id
            : await this.ctx.getHouseholdId();
        const name = input.name.trim().slice(0, 40);
        const target = Math.max(0.01, Number(input.target_amount) || 0);
        const { data, error } = await client
            .from("piggy_banks")
            .insert({
                household_id: householdId,
                owner_id: input.owner_id ?? null,
                name,
                target_amount: target,
            })
            .select()
            .single();
        if (error) throw error;
        return mapPiggyRow(data as PiggyBankRow);
    }

    async updatePiggyBank(
        id: string,
        updates: UpdatePiggyBankInput,
    ): Promise<PiggyBank> {
        const payload: Record<string, unknown> = {};
        if (updates.name !== undefined) {
            payload.name = updates.name.trim().slice(0, 40);
        }
        if (updates.target_amount !== undefined) {
            payload.target_amount = Math.max(
                0.01,
                Number(updates.target_amount) || 0,
            );
        }
        const { data, error } = await this.ctx
            .getClient()
            .from("piggy_banks")
            .update(payload)
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;
        return mapPiggyRow(data as PiggyBankRow);
    }

    async deletePiggyBank(id: string): Promise<void> {
        const { error } = await this.ctx
            .getClient()
            .from("piggy_banks")
            .delete()
            .eq("id", id);
        if (error) throw error;
    }

    async addPiggyCoin(input: AddPiggyCoinInput): Promise<PiggyCoin> {
        const client = this.ctx.getClient();
        const householdId = isValidUuid(input.household_id)
            ? input.household_id
            : await this.ctx.getHouseholdId();
        const amount = Math.round((Number(input.amount) || 0) * 100) / 100;
        if (amount <= 0) {
            throw new Error("Piggy coin amount must be positive");
        }
        const trimmedNote = input.note?.trim().slice(0, 80) || null;
        const { data, error } = await client
            .from("piggy_coins")
            .insert({
                household_id: householdId,
                piggy_id: input.piggy_id,
                member_id: input.member_id ?? null,
                ...(input.expense_id ? { expense_id: input.expense_id } : {}),
                amount,
                note: trimmedNote,
            })
            .select()
            .single();
        if (error) throw error;
        return mapCoinRow(data as PiggyCoinRow);
    }

    async deletePiggyCoin(id: string): Promise<void> {
        const client = this.ctx.getClient();
        const { data, error } = await client
            .from("piggy_coins")
            .delete()
            .eq("id", id)
            .select("expense_id")
            .maybeSingle();
        if (error) throw error;
        const expenseId = (data as { expense_id?: string | null } | null)
            ?.expense_id;
        if (expenseId) {
            const { error: expenseError } = await client
                .from("expenses")
                .delete()
                .eq("id", expenseId);
            if (expenseError) throw expenseError;
        }
    }

    async smashPiggyBank(
        id: string,
        smashedBy: string | null,
    ): Promise<SmashPiggyResult> {
        const client = this.ctx.getClient();
        const { data, error } = await client.rpc("smash_piggy_bank_atomic", {
            p_piggy_id: id,
            p_smashed_by: smashedBy,
            p_target_date: getTodayDateString(),
        });

        if (!error) {
            const payload = data as {
                piggy: PiggyBankRow;
                goal: SavingsGoal | null;
            };
            return {
                piggy: mapPiggyRow(payload.piggy),
                goal: payload.goal ? normalizeGoalStatus(payload.goal) : null,
            };
        }
        if (!isMissingRelationError(error)) {
            throw error;
        }
        return this.smashPiggyBankLegacy(id, smashedBy);
    }

    private async smashPiggyBankLegacy(
        id: string,
        smashedBy: string | null,
    ): Promise<SmashPiggyResult> {
        const client = this.ctx.getClient();
        const [
            { data: piggyData, error: piggyError },
            { data: coinRows, error: coinsError },
        ] = await Promise.all([
            client.from("piggy_banks").select("*").eq("id", id).single(),
            client.from("piggy_coins").select("*").eq("piggy_id", id),
        ]);
        if (piggyError) throw piggyError;
        if (coinsError) throw coinsError;

        const piggy = mapPiggyRow(piggyData as PiggyBankRow);
        if (piggy.smashed_at) {
            throw new Error("Piggy bank is already smashed");
        }
        const coins = ((coinRows ?? []) as PiggyCoinRow[]).map(mapCoinRow);
        const total = piggyTotal(coins, id);

        let goal: SavingsGoal | null = null;
        if (total > 0 && this.peers) {
            goal = await this.peers().service.addGoal({
                household_id: piggy.household_id,
                owner_id: piggy.owner_id,
                title: piggy.name,
                target_amount: total,
                target_date: getTodayDateString(),
                emoji: "🐷",
            });
        }

        const { data, error } = await client
            .from("piggy_banks")
            .update({
                smashed_at: new Date().toISOString(),
                smashed_by: smashedBy,
            })
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;
        return {
            piggy: mapPiggyRow(data as PiggyBankRow),
            goal,
        };
    }
}
