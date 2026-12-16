/** Supabase store for miles pools, transfers, and miles goals. */

import type {
    BulkMilesBalanceUpdateItem,
    CreateMilesGoalInput,
    CreateMilesPoolInput,
    CreateMilesTransferInput,
    MilesConversionRule,
    MilesGoal,
    MilesGoalsResult,
    MilesPool,
    MilesPoolKind,
    MilesPoolsResult,
    MilesTransfer,
    MilesTransfersResult,
    UpdateMilesGoalInput,
    UpdateMilesPoolInput,
} from "../../types/finance";
import { getAirlineProgram } from "../../lib/milesPresets";
import { getLocalTodayIso } from "../../lib/milesMath";
import { isMissingRelationError } from "../../lib/supabaseErrors";
import { isValidUuid } from "../../lib/uuid";
import type { SupabaseContext } from "./context";

interface MilesPoolRow {
    id: string;
    household_id: string;
    owner_id: string;
    name: string;
    kind: MilesPoolKind;
    preset_key: string | null;
    airline_code: string | null;
    unit_label: string;
    balance: number | string;
    conversion_rules: MilesConversionRule[] | null;
    never_expires: boolean;
    next_expiry_date: string | null;
    expiring_points: number | string | null;
    notes: string | null;
    sort_order: number | null;
    updated_at: string;
    created_at: string;
}

interface MilesTransferRow {
    id: string;
    household_id: string;
    source_pool_id: string;
    target_pool_id: string | null;
    target_airline: string;
    points_spent: number | string;
    miles_received: number | string;
    fee_sgd: number | string;
    transferred_at: string;
    notes: string | null;
    created_at: string;
}

interface MilesGoalRow {
    id: string;
    household_id: string;
    owner_id: string | null;
    name: string;
    target_airline: string;
    target_miles: number | string;
    target_date: string | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
}

function mapPoolRow(row: MilesPoolRow): MilesPool {
    return {
        id: row.id,
        household_id: row.household_id,
        owner_id: row.owner_id,
        name: row.name,
        kind: row.kind,
        preset_key: row.preset_key,
        airline_code: row.airline_code,
        unit_label: row.unit_label,
        balance: Number(row.balance) || 0,
        conversion_rules: Array.isArray(row.conversion_rules)
            ? row.conversion_rules
            : [],
        never_expires: Boolean(row.never_expires),
        next_expiry_date: row.next_expiry_date,
        expiring_points:
            row.expiring_points !== null && row.expiring_points !== undefined
                ? Number(row.expiring_points)
                : null,
        notes: row.notes,
        sort_order: row.sort_order,
        updated_at: row.updated_at,
        created_at: row.created_at,
    };
}

function mapTransferRow(row: MilesTransferRow): MilesTransfer {
    return {
        id: row.id,
        household_id: row.household_id,
        source_pool_id: row.source_pool_id,
        target_pool_id: row.target_pool_id,
        target_airline: row.target_airline,
        points_spent: Number(row.points_spent) || 0,
        miles_received: Number(row.miles_received) || 0,
        fee_sgd: Number(row.fee_sgd) || 0,
        transferred_at: row.transferred_at,
        notes: row.notes,
        created_at: row.created_at,
    };
}

function mapGoalRow(row: MilesGoalRow): MilesGoal {
    return {
        id: row.id,
        household_id: row.household_id,
        owner_id: row.owner_id,
        name: row.name,
        target_airline: row.target_airline,
        target_miles: Number(row.target_miles) || 0,
        target_date: row.target_date,
        notes: row.notes,
        created_at: row.created_at,
        updated_at: row.updated_at,
    };
}

export class MilesStore {
    constructor(private readonly ctx: SupabaseContext) {}

    async getMilesPools(): Promise<MilesPoolsResult> {
        if (this.ctx.milesTablesAvailable === false) {
            return { available: false, pools: [] };
        }
        const { data, error } = await this.ctx
            .getClient()
            .from("miles_pools")
            .select("*")
            .order("sort_order", { ascending: true, nullsFirst: false })
            .order("name", { ascending: true });
        if (error) {
            if (isMissingRelationError(error)) {
                this.ctx.milesTablesAvailable = false;
                return { available: false, pools: [] };
            }
            throw error;
        }
        this.ctx.milesTablesAvailable = true;
        return {
            available: true,
            pools: ((data ?? []) as MilesPoolRow[]).map(mapPoolRow),
        };
    }

    async addMilesPool(input: CreateMilesPoolInput): Promise<MilesPool> {
        const client = this.ctx.getClient();
        const householdId = isValidUuid(input.household_id)
            ? input.household_id
            : await this.ctx.getHouseholdId();
        const neverExpires = Boolean(input.never_expires);

        const { data, error } = await client
            .from("miles_pools")
            .insert({
                household_id: householdId,
                owner_id: input.owner_id,
                name: input.name,
                kind: input.kind,
                preset_key: input.preset_key ?? null,
                airline_code:
                    input.kind === "airline"
                        ? (input.airline_code ?? null)
                        : null,
                unit_label:
                    input.unit_label ||
                    (input.kind === "airline" ? "miles" : "points"),
                balance: Math.max(0, Number(input.balance) || 0),
                conversion_rules: input.conversion_rules ?? [],
                never_expires: neverExpires,
                next_expiry_date: neverExpires
                    ? null
                    : (input.next_expiry_date ?? null),
                expiring_points: neverExpires
                    ? null
                    : (input.expiring_points ?? null),
                notes: input.notes ?? null,
                sort_order: input.sort_order ?? null,
            })
            .select()
            .single();
        if (error) throw error;
        return mapPoolRow(data as MilesPoolRow);
    }

    async updateMilesPool(
        id: string,
        updates: UpdateMilesPoolInput,
    ): Promise<MilesPool> {
        const client = this.ctx.getClient();
        const payload: Record<string, unknown> = {
            ...updates,
            updated_at: new Date().toISOString(),
        };
        if (updates.kind === "bank_points") {
            payload.airline_code = null;
        }
        if (updates.never_expires === true) {
            payload.next_expiry_date = null;
            payload.expiring_points = null;
        }
        const { data, error } = await client
            .from("miles_pools")
            .update(payload)
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;
        return mapPoolRow(data as MilesPoolRow);
    }

    async bulkUpdateMilesBalances(
        updates: BulkMilesBalanceUpdateItem[],
    ): Promise<MilesPool[]> {
        const results: MilesPool[] = [];
        for (const item of updates) {
            const payload: UpdateMilesPoolInput = {
                balance: Math.max(0, Number(item.balance) || 0),
            };
            if (item.next_expiry_date !== undefined) {
                payload.next_expiry_date = item.next_expiry_date;
            }
            if (item.expiring_points !== undefined) {
                payload.expiring_points = item.expiring_points;
            }
            results.push(await this.updateMilesPool(item.id, payload));
        }
        return results;
    }

    async deleteMilesPool(id: string): Promise<void> {
        const { error } = await this.ctx
            .getClient()
            .from("miles_pools")
            .delete()
            .eq("id", id);
        if (error) throw error;
    }

    async getMilesTransfers(): Promise<MilesTransfersResult> {
        if (this.ctx.milesTablesAvailable === false) {
            return { available: false, transfers: [] };
        }
        const { data, error } = await this.ctx
            .getClient()
            .from("miles_transfers")
            .select("*")
            .order("transferred_at", { ascending: false })
            .order("created_at", { ascending: false });
        if (error) {
            if (isMissingRelationError(error)) {
                this.ctx.milesTablesAvailable = false;
                return { available: false, transfers: [] };
            }
            throw error;
        }
        this.ctx.milesTablesAvailable = true;
        return {
            available: true,
            transfers: ((data ?? []) as MilesTransferRow[]).map(mapTransferRow),
        };
    }

    async logMilesTransfer(
        input: CreateMilesTransferInput,
    ): Promise<MilesTransfer> {
        const client = this.ctx.getClient();
        const program = input.create_target_pool
            ? getAirlineProgram(input.target_airline)
            : undefined;

        const { data, error } = await client.rpc(
            "log_miles_transfer_atomic",
            {
                p_source_pool_id: input.source_pool_id,
                p_target_airline: input.target_airline,
                p_points_spent: input.points_spent,
                p_miles_received: input.miles_received,
                p_target_pool_id: input.target_pool_id ?? null,
                p_create_target_pool: Boolean(input.create_target_pool),
                p_target_pool_name: program?.shortName ?? input.target_airline,
                p_target_preset_key: program
                    ? `airline_${program.code.toLowerCase()}`
                    : null,
                p_target_unit_label: program?.unitLabel ?? "miles",
                p_target_never_expires: program?.neverExpires ?? false,
                p_fee_sgd: Math.max(0, Number(input.fee_sgd) || 0),
                p_transferred_at: input.transferred_at || getLocalTodayIso(),
                p_notes: input.notes ?? null,
            },
        );

        if (!error) {
            return mapTransferRow(data as MilesTransferRow);
        }
        if (!isMissingRelationError(error)) {
            throw error;
        }
        return this.logMilesTransferLegacy(input);
    }

    private async logMilesTransferLegacy(
        input: CreateMilesTransferInput,
    ): Promise<MilesTransfer> {
        const client = this.ctx.getClient();
        const { data: sourceData, error: sourceErr } = await client
            .from("miles_pools")
            .select("*")
            .eq("id", input.source_pool_id)
            .single();
        if (sourceErr) throw sourceErr;
        const sourcePool = mapPoolRow(sourceData as MilesPoolRow);

        if (input.points_spent <= 0 || input.points_spent > sourcePool.balance) {
            throw new Error("Insufficient points in source pool");
        }

        await this.updateMilesPool(sourcePool.id, {
            balance: Math.max(0, sourcePool.balance - input.points_spent),
        });

        let targetPoolId = input.target_pool_id ?? null;
        if (!targetPoolId && input.create_target_pool) {
            const { data: existingData } = await client
                .from("miles_pools")
                .select("*")
                .eq("household_id", sourcePool.household_id)
                .eq("owner_id", sourcePool.owner_id)
                .eq("kind", "airline")
                .eq("airline_code", input.target_airline)
                .limit(1)
                .maybeSingle();

            if (existingData) {
                targetPoolId = (existingData as MilesPoolRow).id;
            } else {
                const program = getAirlineProgram(input.target_airline);
                const created = await this.addMilesPool({
                    household_id: sourcePool.household_id,
                    owner_id: sourcePool.owner_id,
                    name: program?.shortName ?? input.target_airline,
                    kind: "airline",
                    preset_key: program
                        ? `airline_${program.code.toLowerCase()}`
                        : null,
                    airline_code: input.target_airline,
                    unit_label: program?.unitLabel ?? "miles",
                    balance: 0,
                    never_expires: program?.neverExpires ?? false,
                });
                targetPoolId = created.id;
            }
        }

        if (targetPoolId) {
            const { data: targetData, error: targetErr } = await client
                .from("miles_pools")
                .select("*")
                .eq("id", targetPoolId)
                .maybeSingle();
            if (targetErr) throw targetErr;
            if (targetData) {
                const targetPool = mapPoolRow(targetData as MilesPoolRow);
                await this.updateMilesPool(targetPool.id, {
                    balance: targetPool.balance + input.miles_received,
                });
            }
        }

        const { data, error } = await client
            .from("miles_transfers")
            .insert({
                household_id: sourcePool.household_id,
                source_pool_id: input.source_pool_id,
                target_pool_id: targetPoolId,
                target_airline: input.target_airline,
                points_spent: input.points_spent,
                miles_received: input.miles_received,
                fee_sgd: Math.max(0, Number(input.fee_sgd) || 0),
                transferred_at: input.transferred_at || getLocalTodayIso(),
                notes: input.notes ?? null,
            })
            .select()
            .single();
        if (error) throw error;
        return mapTransferRow(data as MilesTransferRow);
    }

    async deleteMilesTransfer(id: string): Promise<void> {
        const { error } = await this.ctx
            .getClient()
            .from("miles_transfers")
            .delete()
            .eq("id", id);
        if (error) throw error;
    }

    async getMilesGoals(): Promise<MilesGoalsResult> {
        if (this.ctx.milesTablesAvailable === false) {
            return { available: false, goals: [] };
        }
        const { data, error } = await this.ctx
            .getClient()
            .from("miles_goals")
            .select("*")
            .order("target_date", { ascending: true, nullsFirst: false })
            .order("created_at", { ascending: true });
        if (error) {
            if (isMissingRelationError(error)) {
                this.ctx.milesTablesAvailable = false;
                return { available: false, goals: [] };
            }
            throw error;
        }
        this.ctx.milesTablesAvailable = true;
        return {
            available: true,
            goals: ((data ?? []) as MilesGoalRow[]).map(mapGoalRow),
        };
    }

    async addMilesGoal(input: CreateMilesGoalInput): Promise<MilesGoal> {
        const client = this.ctx.getClient();
        const householdId = isValidUuid(input.household_id)
            ? input.household_id
            : await this.ctx.getHouseholdId();
        const { data, error } = await client
            .from("miles_goals")
            .insert({
                household_id: householdId,
                owner_id: input.owner_id ?? null,
                name: input.name,
                target_airline: input.target_airline,
                target_miles: Math.max(1, Number(input.target_miles) || 0),
                target_date: input.target_date ?? null,
                notes: input.notes ?? null,
            })
            .select()
            .single();
        if (error) throw error;
        return mapGoalRow(data as MilesGoalRow);
    }

    async updateMilesGoal(
        id: string,
        updates: UpdateMilesGoalInput,
    ): Promise<MilesGoal> {
        const { data, error } = await this.ctx
            .getClient()
            .from("miles_goals")
            .update({
                ...updates,
                updated_at: new Date().toISOString(),
            })
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;
        return mapGoalRow(data as MilesGoalRow);
    }

    async deleteMilesGoal(id: string): Promise<void> {
        const { error } = await this.ctx
            .getClient()
            .from("miles_goals")
            .delete()
            .eq("id", id);
        if (error) throw error;
    }
}
