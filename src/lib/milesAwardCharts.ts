export type TripType = "one_way" | "round_trip";
export type CabinClass = "economy" | "business";

export interface AwardChartTier {
    id: string;
    airlineCode: string;
    region: string;
    sampleRoutes: string;
    cabin: CabinClass;
    oneWayMiles: number;
}

export interface EvaluatedRedemptionTier extends AwardChartTier {
    tripType: TripType;
    passengers: 1 | 2;
    requiredMiles: number;
    unlocked: boolean;
    shortfall: number;
    progressPercent: number;
}

export const AWARD_CHART_LAST_UPDATED = "2026-11";
export const AWARD_CHART_DISCLAIMER =
    "Estimates based on published Saver award charts from Singapore (SIN). Seat availability, taxes, and carrier surcharges vary.";

export const AWARD_CHART_BENCHMARKS: AwardChartTier[] = [
    // Singapore Airlines KrisFlyer (SIN origin, Saver)
    {
        id: "kf-sea-econ",
        airlineCode: "KF",
        region: "Southeast Asia",
        sampleRoutes: "Bangkok / Bali / Phuket",
        cabin: "economy",
        oneWayMiles: 13500,
    },
    {
        id: "kf-sea-biz",
        airlineCode: "KF",
        region: "Southeast Asia",
        sampleRoutes: "Bangkok / Bali / Phuket",
        cabin: "business",
        oneWayMiles: 24000,
    },
    {
        id: "kf-ea-econ",
        airlineCode: "KF",
        region: "North Asia",
        sampleRoutes: "Tokyo / Seoul / Taipei",
        cabin: "economy",
        oneWayMiles: 27000,
    },
    {
        id: "kf-ea-biz",
        airlineCode: "KF",
        region: "North Asia",
        sampleRoutes: "Tokyo / Seoul / Taipei",
        cabin: "business",
        oneWayMiles: 52000,
    },
    {
        id: "kf-eu-econ",
        airlineCode: "KF",
        region: "Europe",
        sampleRoutes: "London / Paris / Frankfurt",
        cabin: "economy",
        oneWayMiles: 42000,
    },
    {
        id: "kf-eu-biz",
        airlineCode: "KF",
        region: "Europe",
        sampleRoutes: "London / Paris / Frankfurt",
        cabin: "business",
        oneWayMiles: 103500,
    },

    // Cathay Asia Miles (SIN origin, Standard Award)
    {
        id: "am-hk-econ",
        airlineCode: "AM",
        region: "Short-Haul Asia",
        sampleRoutes: "Hong Kong / Taipei / Bangkok",
        cabin: "economy",
        oneWayMiles: 12500,
    },
    {
        id: "am-hk-biz",
        airlineCode: "AM",
        region: "Short-Haul Asia",
        sampleRoutes: "Hong Kong / Taipei / Bangkok",
        cabin: "business",
        oneWayMiles: 32000,
    },
    {
        id: "am-ea-econ",
        airlineCode: "AM",
        region: "Japan & Korea",
        sampleRoutes: "Tokyo / Osaka / Seoul",
        cabin: "economy",
        oneWayMiles: 20000,
    },
    {
        id: "am-ea-biz",
        airlineCode: "AM",
        region: "Japan & Korea",
        sampleRoutes: "Tokyo / Osaka / Seoul",
        cabin: "business",
        oneWayMiles: 58000,
    },
    {
        id: "am-eu-biz",
        airlineCode: "AM",
        region: "Europe",
        sampleRoutes: "London / Amsterdam / Zurich",
        cabin: "business",
        oneWayMiles: 84000,
    },

    // Avios (BA / Qatar Privilege Club, SIN origin)
    {
        id: "avios-sea-econ",
        airlineCode: "AVIOS",
        region: "Regional Partner",
        sampleRoutes: "Kuala Lumpur / Bangkok / Hong Kong",
        cabin: "economy",
        oneWayMiles: 11000,
    },
    {
        id: "avios-me-econ",
        airlineCode: "AVIOS",
        region: "Middle East",
        sampleRoutes: "Doha (Qatar Airways)",
        cabin: "economy",
        oneWayMiles: 25000,
    },
    {
        id: "avios-me-biz",
        airlineCode: "AVIOS",
        region: "Middle East (Qsuite)",
        sampleRoutes: "Doha (Qatar Airways)",
        cabin: "business",
        oneWayMiles: 50000,
    },
    {
        id: "avios-eu-econ",
        airlineCode: "AVIOS",
        region: "Europe",
        sampleRoutes: "London / Paris / Rome",
        cabin: "economy",
        oneWayMiles: 37500,
    },
    {
        id: "avios-eu-biz",
        airlineCode: "AVIOS",
        region: "Europe (Qsuite / Club)",
        sampleRoutes: "London / Paris / Rome",
        cabin: "business",
        oneWayMiles: 75000,
    },

    // EVA Air Infinity MileageLands (SIN origin)
    {
        id: "eva-tw-econ",
        airlineCode: "EVA",
        region: "Taiwan",
        sampleRoutes: "Taipei",
        cabin: "economy",
        oneWayMiles: 17500,
    },
    {
        id: "eva-tw-biz",
        airlineCode: "EVA",
        region: "Taiwan",
        sampleRoutes: "Taipei (Royal Laurel)",
        cabin: "business",
        oneWayMiles: 25000,
    },
    {
        id: "eva-ea-biz",
        airlineCode: "EVA",
        region: "North Asia",
        sampleRoutes: "Tokyo / Osaka / Seoul",
        cabin: "business",
        oneWayMiles: 35000,
    },
    {
        id: "eva-us-biz",
        airlineCode: "EVA",
        region: "North America",
        sampleRoutes: "Los Angeles / San Francisco / Vancouver",
        cabin: "business",
        oneWayMiles: 80000,
    },

    // Air France-KLM Flying Blue (SIN origin, Saver floor)
    {
        id: "fb-sea-econ",
        airlineCode: "FB",
        region: "Regional",
        sampleRoutes: "Bali / Jakarta / Taipei",
        cabin: "economy",
        oneWayMiles: 10000,
    },
    {
        id: "fb-eu-econ",
        airlineCode: "FB",
        region: "Europe",
        sampleRoutes: "Paris / Amsterdam",
        cabin: "economy",
        oneWayMiles: 25000,
    },
    {
        id: "fb-eu-biz",
        airlineCode: "FB",
        region: "Europe",
        sampleRoutes: "Paris / Amsterdam",
        cabin: "business",
        oneWayMiles: 60000,
    },

    // JAL Mileage Bank (SIN origin)
    {
        id: "jal-jp-econ",
        airlineCode: "JAL",
        region: "Japan",
        sampleRoutes: "Tokyo / Osaka",
        cabin: "economy",
        oneWayMiles: 18500,
    },
    {
        id: "jal-jp-biz",
        airlineCode: "JAL",
        region: "Japan",
        sampleRoutes: "Tokyo / Osaka",
        cabin: "business",
        oneWayMiles: 40000,
    },
    {
        id: "jal-eu-biz",
        airlineCode: "JAL",
        region: "Europe",
        sampleRoutes: "London / Paris / Helsinki",
        cabin: "business",
        oneWayMiles: 75000,
    },
];

export function evaluateRedemptionTiers(
    airlineCode: string,
    convertibleMiles: number,
    options: { tripType: TripType; passengers: 1 | 2 },
): EvaluatedRedemptionTier[] {
    const multiplier =
        (options.tripType === "round_trip" ? 2 : 1) * options.passengers;
    const balance = Math.max(0, Math.floor(convertibleMiles));

    return AWARD_CHART_BENCHMARKS.filter(
        (tier) => tier.airlineCode === airlineCode,
    ).map((tier) => {
        const requiredMiles = tier.oneWayMiles * multiplier;
        const shortfall = Math.max(0, requiredMiles - balance);
        const progressPercent =
            requiredMiles > 0
                ? Math.min(100, Math.round((balance / requiredMiles) * 100))
                : 0;
        return {
            ...tier,
            tripType: options.tripType,
            passengers: options.passengers,
            requiredMiles,
            unlocked: balance >= requiredMiles,
            shortfall,
            progressPercent,
        };
    });
}

/**
 * The tiers worth showing first: the priciest ones already unlocked plus the
 * nearest ones still out of reach, cheapest first. Leans towards locked
 * tiers (two at most from each side when both have enough).
 */
export function pickFeaturedTiers(
    tiers: EvaluatedRedemptionTier[],
    max: number,
): EvaluatedRedemptionTier[] {
    const sorted = [...tiers].sort((a, b) => a.requiredMiles - b.requiredMiles);
    const unlocked = sorted.filter((t) => t.unlocked);
    const locked = sorted.filter((t) => !t.unlocked);
    const lockedTake = Math.min(
        locked.length,
        Math.max(max - unlocked.length, Math.ceil(max / 2)),
    );
    const unlockedTake = Math.min(unlocked.length, max - lockedTake);
    return [
        ...unlocked.slice(unlocked.length - unlockedTake),
        ...locked.slice(0, lockedTake),
    ];
}
