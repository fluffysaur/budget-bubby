/** In-memory mock of the household domain. */

import { normalizeHouseholdSettings } from "../../lib/roadmap/goalSettings";
import {
    DEFAULT_HOUSEHOLD_CURRENCY,
    DEFAULT_HOUSEHOLD_TIMEZONE,
    setHouseholdLocale,
    type HouseholdLocaleSettings,
} from "../../lib/householdLocale";
import type {
    Household,
    HouseholdOverview,
    HouseholdSettingsInput,
} from "../../types/finance";
import type { ProfileColour } from "../../lib/personalColours";
import { calculateHouseholdSettlement } from "../../lib/financialFormulas";
import { cloneDeep } from "./context";
import type { MockContext } from "./context";

export class HouseholdStore {
    constructor(private readonly ctx: MockContext) {}

    async getHouseholdSettings(): Promise<HouseholdLocaleSettings> {
        const hh = this.ctx.state.household;
        const settings: HouseholdLocaleSettings = {
            currency: hh.currency || DEFAULT_HOUSEHOLD_CURRENCY,
            timezone: hh.timezone || DEFAULT_HOUSEHOLD_TIMEZONE,
        };
        setHouseholdLocale(settings);
        return settings;
    }

    async updateHouseholdSettings(
        settings: HouseholdSettingsInput,
    ): Promise<Household> {
        Object.assign(
            this.ctx.state.household,
            normalizeHouseholdSettings(settings),
        );
        this.ctx.persist();
        setHouseholdLocale({
            currency: this.ctx.state.household.currency,
            timezone: this.ctx.state.household.timezone,
        });
        return cloneDeep(this.ctx.state.household);
    }

    async getHouseholdOverview(): Promise<HouseholdOverview> {
        setHouseholdLocale({
            currency: this.ctx.state.household.currency,
            timezone: this.ctx.state.household.timezone,
        });
        const accounts = this.ctx.state.accounts;
        const totalAssets =
            Math.round(accounts.reduce((sum, a) => sum + a.balance, 0) * 100) /
            100;

        const trueNetWorth = totalAssets;

        const settlementSummary = calculateHouseholdSettlement(
            this.ctx.state.expenses,
            this.ctx.state.members,
        );

        const activeGoals = this.ctx.state.savingsGoals.filter(
            (g) => g.status !== "achieved",
        );

        return {
            household: cloneDeep(this.ctx.state.household),
            members: cloneDeep(this.ctx.state.members),
            totalAssets,
            trueNetWorth,
            settlementSummary,
            activeGoals: cloneDeep(activeGoals),
            upcomingBills: cloneDeep(this.ctx.state.recurringItems),
        };
    }

    async hatchMemberBubby(memberId: string): Promise<string> {
        const now = new Date().toISOString();
        const member = this.ctx.state.members.find((m) => m.id === memberId);
        if (member && !member.bubby_hatched_at) {
            member.bubby_hatched_at = now;
            this.ctx.persist();
        }
        return member?.bubby_hatched_at ?? now;
    }

    async setMemberProfileColour(
        memberId: string,
        colour: ProfileColour,
    ): Promise<void> {
        const member = this.ctx.state.members.find((m) => m.id === memberId);
        if (!member) throw new Error("Member not found");
        member.profile_colour = colour;
        this.ctx.persist();
    }
}
