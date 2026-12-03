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
import { cloneDeep } from "./context";
import type { MockContext } from "./context";

export class PiggyStore {
    constructor(private readonly ctx: MockContext) {}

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
        const coin: PiggyCoin = {
            id: generateUuid(),
            household_id: input.household_id || this.ctx.state.household.id,
            piggy_id: input.piggy_id,
            member_id: input.member_id ?? null,
            amount: Math.max(0.01, Number(input.amount) || 0),
            note: input.note?.trim().slice(0, 80) || null,
            created_at: new Date().toISOString(),
        };
        coins.unshift(coin);
        this.ctx.persist();
        return cloneDeep(coin);
    }

    async deletePiggyCoin(id: string): Promise<void> {
        const coins = this.ensureCoins();
        this.ctx.state.piggyCoins = coins.filter((c) => c.id !== id);
        this.ctx.persist();
    }

    async smashPiggyBank(
        id: string,
        smashedBy: string | null,
    ): Promise<PiggyBank> {
        const piggies = this.ensurePiggies();
        const idx = piggies.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error("Piggy bank not found");
        const updated: PiggyBank = {
            ...piggies[idx],
            smashed_at: new Date().toISOString(),
            smashed_by: smashedBy,
        };
        piggies[idx] = updated;
        this.ctx.persist();
        return cloneDeep(updated);
    }
}
