/** In-memory mock store for miles pools, transfers, and goals. */

import type {
    BulkMilesBalanceUpdateItem,
    CreateMilesGoalInput,
    CreateMilesPoolInput,
    CreateMilesTransferInput,
    MilesGoal,
    MilesGoalsResult,
    MilesPool,
    MilesPoolsResult,
    MilesTransfer,
    MilesTransfersResult,
    UpdateMilesGoalInput,
    UpdateMilesPoolInput,
} from "../../types/finance";
import { getAirlineProgram } from "../../lib/milesPresets";
import { getLocalTodayIso } from "../../lib/milesMath";
import { generateUuid } from "../../lib/uuid";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";

export class MilesStore {
    constructor(private readonly ctx: MockContext) {}

    private ensurePools(): MilesPool[] {
        return (this.ctx.state.milesPools ??= []);
    }

    private ensureTransfers(): MilesTransfer[] {
        return (this.ctx.state.milesTransfers ??= []);
    }

    private ensureGoals(): MilesGoal[] {
        return (this.ctx.state.milesGoals ??= []);
    }

    async getMilesPools(): Promise<MilesPoolsResult> {
        const pools = this.ensurePools().slice().sort((a, b) => {
            const ao = a.sort_order ?? Number.MAX_SAFE_INTEGER;
            const bo = b.sort_order ?? Number.MAX_SAFE_INTEGER;
            if (ao !== bo) return ao - bo;
            return a.name.localeCompare(b.name);
        });
        return { available: true, pools: cloneDeep(pools) };
    }

    async addMilesPool(input: CreateMilesPoolInput): Promise<MilesPool> {
        const pools = this.ensurePools();
        const now = new Date().toISOString();
        const pool: MilesPool = {
            id: generateUuid(),
            household_id: input.household_id || this.ctx.state.household.id,
            owner_id: input.owner_id,
            name: input.name,
            kind: input.kind,
            preset_key: input.preset_key ?? null,
            airline_code:
                input.kind === "airline" ? (input.airline_code ?? null) : null,
            unit_label:
                input.unit_label ||
                (input.kind === "airline" ? "miles" : "points"),
            balance: Math.max(0, Number(input.balance) || 0),
            conversion_rules: cloneDeep(input.conversion_rules ?? []),
            never_expires: Boolean(input.never_expires),
            next_expiry_date: input.never_expires
                ? null
                : (input.next_expiry_date ?? null),
            expiring_points: input.never_expires
                ? null
                : (input.expiring_points ?? null),
            notes: input.notes ?? null,
            sort_order: input.sort_order ?? pools.length + 1,
            updated_at: now,
            created_at: now,
        };
        pools.push(pool);
        this.ctx.persist();
        return cloneDeep(pool);
    }

    async updateMilesPool(
        id: string,
        updates: UpdateMilesPoolInput,
    ): Promise<MilesPool> {
        const pools = this.ensurePools();
        const idx = pools.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error("Miles pool not found");
        const current = pools[idx];
        const nextKind = updates.kind ?? current.kind;
        const nextNeverExpires =
            updates.never_expires ?? current.never_expires;

        const updated: MilesPool = {
            ...current,
            ...updates,
            kind: nextKind,
            airline_code:
                nextKind === "airline"
                    ? (updates.airline_code ?? current.airline_code ?? null)
                    : null,
            never_expires: nextNeverExpires,
            next_expiry_date: nextNeverExpires
                ? null
                : (updates.next_expiry_date !== undefined
                      ? updates.next_expiry_date
                      : current.next_expiry_date),
            expiring_points: nextNeverExpires
                ? null
                : (updates.expiring_points !== undefined
                      ? updates.expiring_points
                      : current.expiring_points),
            conversion_rules:
                updates.conversion_rules !== undefined
                    ? cloneDeep(updates.conversion_rules)
                    : current.conversion_rules,
            updated_at: new Date().toISOString(),
        };
        pools[idx] = updated;
        this.ctx.persist();
        return cloneDeep(updated);
    }

    async bulkUpdateMilesBalances(
        updates: BulkMilesBalanceUpdateItem[],
    ): Promise<MilesPool[]> {
        const pools = this.ensurePools();
        const now = new Date().toISOString();
        const updatedList: MilesPool[] = [];

        for (const item of updates) {
            const idx = pools.findIndex((p) => p.id === item.id);
            if (idx === -1) continue;
            const current = pools[idx];
            const updated: MilesPool = {
                ...current,
                balance: Math.max(0, Number(item.balance) || 0),
                next_expiry_date:
                    current.never_expires
                        ? null
                        : item.next_expiry_date !== undefined
                          ? item.next_expiry_date
                          : current.next_expiry_date,
                expiring_points:
                    current.never_expires
                        ? null
                        : item.expiring_points !== undefined
                          ? item.expiring_points
                          : current.expiring_points,
                updated_at: now,
            };
            pools[idx] = updated;
            updatedList.push(cloneDeep(updated));
        }

        this.ctx.persist();
        return updatedList;
    }

    async deleteMilesPool(id: string): Promise<void> {
        const pools = this.ensurePools();
        this.ctx.state.milesPools = pools.filter((p) => p.id !== id);
        this.ctx.state.milesTransfers = this.ensureTransfers().filter(
            (t) => t.source_pool_id !== id,
        );
        this.ctx.persist();
    }

    async getMilesTransfers(): Promise<MilesTransfersResult> {
        const transfers = this.ensureTransfers()
            .slice()
            .sort((a, b) => b.transferred_at.localeCompare(a.transferred_at));
        return { available: true, transfers: cloneDeep(transfers) };
    }

    async logMilesTransfer(
        input: CreateMilesTransferInput,
    ): Promise<MilesTransfer> {
        const pools = this.ensurePools();
        const sourceIdx = pools.findIndex((p) => p.id === input.source_pool_id);
        if (sourceIdx === -1) throw new Error("Source miles pool not found");
        const sourcePool = pools[sourceIdx];

        if (input.points_spent <= 0 || input.points_spent > sourcePool.balance) {
            throw new Error("Insufficient points in source pool");
        }

        const now = new Date().toISOString();
        pools[sourceIdx] = {
            ...sourcePool,
            balance: Math.max(0, sourcePool.balance - input.points_spent),
            updated_at: now,
        };

        let targetPoolId = input.target_pool_id ?? null;
        if (!targetPoolId && input.create_target_pool) {
            const existing = pools.find(
                (p) =>
                    p.kind === "airline" &&
                    p.owner_id === sourcePool.owner_id &&
                    p.airline_code === input.target_airline,
            );
            if (existing) {
                targetPoolId = existing.id;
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
            const targetIdx = pools.findIndex((p) => p.id === targetPoolId);
            if (targetIdx !== -1) {
                pools[targetIdx] = {
                    ...pools[targetIdx],
                    balance: pools[targetIdx].balance + input.miles_received,
                    updated_at: now,
                };
            }
        }

        const transfer: MilesTransfer = {
            id: generateUuid(),
            household_id: input.household_id || sourcePool.household_id,
            source_pool_id: input.source_pool_id,
            target_pool_id: targetPoolId,
            target_airline: input.target_airline,
            points_spent: input.points_spent,
            miles_received: input.miles_received,
            fee_sgd: Math.max(0, Number(input.fee_sgd) || 0),
            transferred_at: input.transferred_at || getLocalTodayIso(),
            notes: input.notes ?? null,
            created_at: now,
        };
        this.ensureTransfers().unshift(transfer);
        this.ctx.persist();
        return cloneDeep(transfer);
    }

    async deleteMilesTransfer(id: string): Promise<void> {
        this.ctx.state.milesTransfers = this.ensureTransfers().filter(
            (t) => t.id !== id,
        );
        this.ctx.persist();
    }

    async getMilesGoals(): Promise<MilesGoalsResult> {
        const goals = this.ensureGoals()
            .slice()
            .sort((a, b) =>
                (a.target_date ?? "9999-12-31").localeCompare(
                    b.target_date ?? "9999-12-31",
                ),
            );
        return { available: true, goals: cloneDeep(goals) };
    }

    async addMilesGoal(input: CreateMilesGoalInput): Promise<MilesGoal> {
        const now = new Date().toISOString();
        const goal: MilesGoal = {
            id: generateUuid(),
            household_id: input.household_id || this.ctx.state.household.id,
            owner_id: input.owner_id ?? null,
            name: input.name,
            target_airline: input.target_airline,
            target_miles: Math.max(1, Number(input.target_miles) || 0),
            target_date: input.target_date ?? null,
            notes: input.notes ?? null,
            created_at: now,
            updated_at: now,
        };
        this.ensureGoals().push(goal);
        this.ctx.persist();
        return cloneDeep(goal);
    }

    async updateMilesGoal(
        id: string,
        updates: UpdateMilesGoalInput,
    ): Promise<MilesGoal> {
        const goals = this.ensureGoals();
        const idx = goals.findIndex((g) => g.id === id);
        if (idx === -1) throw new Error("Miles goal not found");
        const updated: MilesGoal = {
            ...goals[idx],
            ...updates,
            updated_at: new Date().toISOString(),
        };
        goals[idx] = updated;
        this.ctx.persist();
        return cloneDeep(updated);
    }

    async deleteMilesGoal(id: string): Promise<void> {
        this.ctx.state.milesGoals = this.ensureGoals().filter(
            (g) => g.id !== id,
        );
        this.ctx.persist();
    }
}
