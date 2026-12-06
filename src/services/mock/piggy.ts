/** In-memory mock store for Piggy Bank savings jars and coin drops. */

import type {
    AddPiggyCoinInput,
    CreatePiggyBankInput,
    PiggyBank,
    PiggyBanksResult,
    PiggyCoin,
    UpdatePiggyBankInput,
} from "../../types/finance";
import { generateUuid } from "../../lib/uuid";
import { getCurrentMonth } from "../../lib/dateUtils";
import { piggyTotal } from "../../lib/piggyBank";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";
import type { BudgetStore } from "./budget";

export class PiggyStore {
    constructor(
        private readonly ctx: MockContext,
        private readonly getBudget?: () => BudgetStore,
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
        if (rawAmount === 0) {
            throw new Error("Piggy coin amount cannot be zero");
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
        month?: string,
    ): Promise<PiggyBank> {
        const piggies = this.ensurePiggies();
        const idx = piggies.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error("Piggy bank not found");
        const piggy = piggies[idx];
        const coins = this.ensureCoins();
        const remainder = piggyTotal(coins, id);

        if (remainder > 0) {
            const targetMonth = month || getCurrentMonth();
            const targetMemberId = piggy.owner_id ?? smashedBy;
            if (targetMemberId && this.getBudget) {
                await this.getBudget().addToMonthlyBuffer(
                    targetMonth,
                    targetMemberId,
                    remainder,
                );
            }
            coins.unshift({
                id: generateUuid(),
                household_id: piggy.household_id,
                piggy_id: id,
                member_id: smashedBy,
                expense_id: null,
                amount: -remainder,
                note: `Moved to Buffer (${targetMonth})`,
                created_at: new Date().toISOString(),
            });
        }

        const updated: PiggyBank = {
            ...piggy,
            smashed_at: new Date().toISOString(),
            smashed_by: smashedBy,
        };
        piggies[idx] = updated;
        this.ctx.persist();
        return cloneDeep(updated);
    }
}
