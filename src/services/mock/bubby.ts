/** In-memory mock of the household's Bubby snack collection. */

import type { BubbySnack, BubbySnacksResult } from "../../types/finance";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";

export class BubbyStore {
    constructor(private readonly ctx: MockContext) {}

    async getBubbySnacks(): Promise<BubbySnacksResult> {
        return {
            available: true,
            snacks: cloneDeep(this.ctx.state.bubbySnacks ?? []),
        };
    }

    async addBubbySnacks(snacks: BubbySnack[]): Promise<boolean> {
        const saved = (this.ctx.state.bubbySnacks ??= []);
        for (const snack of snacks) {
            // First save of a week wins, like the unique (household, week) key
            if (saved.some((s) => s.week === snack.week)) continue;
            saved.push(cloneDeep(snack));
        }
        this.ctx.persist();
        return true;
    }
}
