import {
    evaluateRedemptionTiers,
    pickFeaturedTiers,
    type EvaluatedRedemptionTier,
    type TripType,
} from "./milesAwardCharts";
import { getAirlineLabel } from "./milesPresets";

/** Prefill for the Add Goal form. */
export interface MilesGoalDraft {
    name: string;
    target_airline: string;
    target_miles: number;
    owner_id?: string | null;
    notes?: string | null;
}

export interface GoalSuggestion {
    tier: EvaluatedRedemptionTier;
    draft: MilesGoalDraft;
}

export function getCabinLabel(tier: EvaluatedRedemptionTier): string {
    return tier.cabin === "business" ? "Business" : "Economy";
}

/** A goal draft for one award tier, named "Region Cabin (for 2)". */
export function buildTierGoalDraft(
    tier: EvaluatedRedemptionTier,
    ownerId: string | null,
): MilesGoalDraft {
    const tripLabel: Record<TripType, string> = {
        round_trip: "Round-trip",
        one_way: "One-way",
    };
    const paxSuffix = tier.passengers === 2 ? " for 2" : "";
    return {
        name: `${tier.region} ${getCabinLabel(tier)}${paxSuffix}`,
        target_airline: tier.airlineCode,
        target_miles: tier.requiredMiles,
        owner_id: ownerId,
        notes: `${getAirlineLabel(tier.airlineCode)} ${tripLabel[tier.tripType]} Saver (${tier.sampleRoutes})`,
    };
}

/**
 * Return-trip goals around the miles already held: the priciest trip that
 * is bookable now and the nearest ones still out of reach.
 */
export function getGoalSuggestions(options: {
    airlineCode: string;
    convertibleMiles: number;
    passengers: 1 | 2;
    ownerId: string | null;
    max?: number;
}): GoalSuggestion[] {
    const tiers = evaluateRedemptionTiers(
        options.airlineCode,
        options.convertibleMiles,
        { tripType: "round_trip", passengers: options.passengers },
    );
    return pickFeaturedTiers(tiers, options.max ?? 3).map((tier) => ({
        tier,
        draft: buildTierGoalDraft(tier, options.ownerId),
    }));
}
