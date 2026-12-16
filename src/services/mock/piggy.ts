/** In-memory mock store for Piggy Bank savings jars and coin drops. */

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
import { generateUuid } from "../../lib/uuid";
import { getTodayDateString } from "../../lib/dateUtils";
import { piggyTotal } from "../../lib/piggyBank";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";
import type { GoalsStore } from "./goals";

export class PiggyStore {
    constructor(
        private readonly ctx: MockContext,
        private readonly getGoals?: () => GoalsStore,
    ) {}

    private ensurePiggies(): PiggyBank[] {
        return (this.ctx.state.piggyBanks ??= []);
    }

    private ensureCoins(): PiggyCoin[] {
        return (this.ctx.state.piggyCoins ??= []);
    }

    async getPiggyBanks(): Promise<PiggyBanksResult> {
        const piggies = this.ensurePiggies()
            .slice()
            .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
        const coins = this.ensureCoins()
            .slice()
            .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
        return {
            piggies: cloneDeep(piggies),
            coins: cloneDeep(coins),
        };
    }

    async createPiggyBank(input: CreatePiggyBankInput): Promise<PiggyBank> {
        const piggies = this.ensurePiggies();
        const piggy: PiggyBank = {
            id: generateUuid(),
            household_id: input.household_id || this.ctx.state.household.id,
            owner_id: input.owner_id ?? null,
            name: input.name.trim().slice(0, 40),
            target_amount: Math.max(0.01, Number(input.target_amount) || 0),
            smashed_at: null,
            smashed_by: null,
            created_at: new Date().toISOString(),
        };
        piggies.unshift(piggy);
        this.ctx.persist();
        return cloneDeep(piggy);
    }

    async updatePiggyBank(
        id: string,
        updates: UpdatePiggyBankInput,
    ): Promise<PiggyBank> {
        const piggies = this.ensurePiggies();
        const idx = piggies.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error("Piggy bank not found");
        const current = piggies[idx];
        const updated: PiggyBank = {
            ...current,
            name:
                updates.name !== undefined
                    ? updates.name.trim().slice(0, 40)
                    : current.name,
            target_amount:
                updates.target_amount !== undefined
                    ? Math.max(0.01, Number(updates.target_amount) || 0)
                    : current.target_amount,
        };
        piggies[idx] = updated;
        this.ctx.persist();
        return cloneDeep(updated);
    }

    async deletePiggyBank(id: string): Promise<void> {
        const piggies = this.ensurePiggies();
        const coins = this.ensureCoins();
        this.ctx.state.piggyBanks = piggies.filter((p) => p.id !== id);
        this.ctx.state.piggyCoins = coins.filter((c) => c.piggy_id !== id);
        this.ctx.persist();
    }

    async addPiggyCoin(input: AddPiggyCoinInput): Promise<PiggyCoin> {
        const coins = this.ensureCoins();
        const rawAmount = Math.round((Number(input.amount) || 0) * 100) / 100;
        if (rawAmount <= 0) {
            throw new Error("Piggy coin amount must be positive");
        }
        const coin: PiggyCoin = {
            id: generateUuid(),
            household_id: input.household_id || this.ctx.state.household.id,
            piggy_id: input.piggy_id,
            member_id: input.member_id ?? null,
            expense_id: input.expense_id ?? null,
            amount: rawAmount,
            note: input.note?.trim().slice(0, 80) || null,
            created_at: new Date().toISOString(),
        };
        coins.unshift(coin);
        this.ctx.persist();
        return cloneDeep(coin);
    }

    async deletePiggyCoin(id: string): Promise<void> {
        const coins = this.ensureCoins();
        const target = coins.find((c) => c.id === id);
        this.ctx.state.piggyCoins = coins.filter((c) => c.id !== id);
        if (target?.expense_id) {
            this.ctx.state.expenses = this.ctx.state.expenses.filter(
                (e) => e.id !== target.expense_id,
            );
        }
        this.ctx.persist();
    }

    async smashPiggyBank(
        id: string,
        smashedBy: string | null,
    ): Promise<SmashPiggyResult> {
        const piggies = this.ensurePiggies();
        const idx = piggies.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error("Piggy bank not found");
        const piggy = piggies[idx];
        if (piggy.smashed_at) {
            throw new Error("Piggy bank is already smashed");
        }
        const coins = this.ensureCoins();
        const total = piggyTotal(coins, id);

        let goal: SavingsGoal | null = null;
        if (total > 0 && this.getGoals) {
            goal = await this.getGoals().addGoal({
                household_id: piggy.household_id,
                owner_id: piggy.owner_id,
                title: piggy.name,
                target_amount: total,
                target_date: getTodayDateString(),
                emoji: "🐷",
            });
        }

        const updated: PiggyBank = {
            ...piggy,
            smashed_at: new Date().toISOString(),
            smashed_by: smashedBy,
        };
        piggies[idx] = updated;
        this.ctx.persist();
        return {
            piggy: cloneDeep(updated),
            goal: goal ? cloneDeep(goal) : null,
        };
    }
}
