import { useMemo, useState } from "react";
import type { Perspective } from "../../../types/finance";
import {
    AWARD_CHART_DISCLAIMER,
    AWARD_CHART_LAST_UPDATED,
    evaluateRedemptionTiers,
    pickFeaturedTiers,
    type TripType,
} from "../../../lib/milesAwardCharts";
import { formatMilesCount } from "../../../lib/milesMath";
import { getAirlineLabel } from "../../../lib/milesPresets";
import { SegmentedToggle } from "../SegmentedToggle";
import { Badge, Button, Card, TooltipPopover, TruncatedText } from "../../ui";
import type { MilesGoalDraft } from "./AddEditMilesGoalModal";

export interface MilesRedemptionEstimatorProps {
    airlineCode: string;
    convertibleMiles: number;
    perspective: Perspective;
    activeMemberId?: string;
    onSetGoal: (draft: MilesGoalDraft) => void;
}

const FEATURED_COUNT = 4;

export function MilesRedemptionEstimator({
    airlineCode,
    convertibleMiles,
    perspective,
    activeMemberId,
    onSetGoal,
}: MilesRedemptionEstimatorProps) {
    const isHousehold = perspective === "household";
    const [tripType, setTripType] = useState<TripType>("round_trip");
    const [passengers, setPassengers] = useState<"1" | "2">(
        isHousehold ? "2" : "1",
    );
    const [showAll, setShowAll] = useState(false);

    const effectivePassengers: 1 | 2 =
        isHousehold && passengers === "2" ? 2 : 1;

    const tiers = useMemo(
        () =>
            evaluateRedemptionTiers(airlineCode, convertibleMiles, {
                tripType,
                passengers: effectivePassengers,
            }),
        [airlineCode, convertibleMiles, tripType, effectivePassengers],
    );

    const unlockedCount = useMemo(
        () => tiers.filter((t) => t.unlocked).length,
        [tiers],
    );

    const visibleTiers = useMemo(
        () =>
            showAll
                ? [...tiers].sort((a, b) => a.requiredMiles - b.requiredMiles)
                : pickFeaturedTiers(tiers, FEATURED_COUNT),
        [tiers, showAll],
    );

    if (tiers.length === 0) return null;

    const airlineLabel = getAirlineLabel(airlineCode);
    const tripLabel = tripType === "round_trip" ? "Round-trip" : "One-way";
    const paxSuffix = effectivePassengers === 2 ? " for 2" : "";

    return (
        <section className="space-y-3" data-testid="miles-redemption-estimator">
            <div className="flex items-center gap-2">
                <h3 className="text-base font-bold font-display text-(--text-ink)">
                    Flight Estimates
                </h3>
                <Badge variant="mint" size="sm" className="whitespace-nowrap">
                    {unlockedCount} unlocked
                </Badge>
                <span className="ml-auto">
                    <TooltipPopover
                        title="Award Chart Benchmark"
                        ariaLabel="Award chart disclaimer"
                    >
                        <p className="text-xs leading-relaxed">
                            {AWARD_CHART_DISCLAIMER}
                        </p>
                        <p className="mt-1 text-xs font-bold">
                            Chart {AWARD_CHART_LAST_UPDATED}
                        </p>
                    </TooltipPopover>
                </span>
            </div>

            <div className="flex items-center gap-2">
                <SegmentedToggle<TripType>
                    label="Trip type"
                    value={tripType}
                    onChange={setTripType}
                    options={[
                        {
                            value: "round_trip",
                            label: "Round-Trip",
                            content: <span>Return</span>,
                        },
                        {
                            value: "one_way",
                            label: "One-Way",
                            content: <span>One-way</span>,
                        },
                    ]}
                />
                {isHousehold && (
                    <SegmentedToggle<"1" | "2">
                        label="Passengers"
                        value={passengers}
                        onChange={setPassengers}
                        options={[
                            {
                                value: "1",
                                label: "1 Passenger",
                                content: <span>1 pax</span>,
                            },
                            {
                                value: "2",
                                label: "2 Passengers",
                                content: <span>2 pax</span>,
                            },
                        ]}
                    />
                )}
            </div>

            <Card variant="white" elevation="sm" padding="none">
                <ul className="divide-y-2 divide-(--border-subtle)">
                    {visibleTiers.map((tier) => {
                        const cabinLabel =
                            tier.cabin === "business" ? "Business" : "Economy";
                        return (
                            <li
                                key={tier.id}
                                data-testid={`redemption-tier-${tier.id}`}
                                className={`flex items-center gap-3 px-3 py-2.5 ${
                                    tier.unlocked
                                        ? "bg-(--pastel-mint-subtle)"
                                        : ""
                                }`}
                            >
                                <span className="min-w-0 flex-1">
                                    <TruncatedText
                                        text={tier.region}
                                        className="text-sm font-bold text-(--text-ink)"
                                    />
                                    {/* Cabin stays whole; only the routes truncate. */}
                                    <span className="flex min-w-0 items-center text-xs text-(--text-muted)">
                                        <span className="shrink-0 font-bold">
                                            {cabinLabel}
                                        </span>
                                        <span className="ml-2 min-w-0 truncate border-l border-(--border-subtle) pl-2">
                                            {tier.sampleRoutes}
                                        </span>
                                    </span>
                                </span>
                                <span className="flex shrink-0 flex-col items-end">
                                    <span className="font-display text-sm font-black tabular-nums text-(--text-ink)">
                                        {formatMilesCount(tier.requiredMiles)}
                                    </span>
                                    <span className="text-[11px] font-bold tabular-nums">
                                        {tier.unlocked ? (
                                            <span className="text-emerald-700 dark:text-(--pastel-mint)">
                                                Unlocked
                                            </span>
                                        ) : (
                                            <span className="text-(--text-muted)">
                                                {formatMilesCount(
                                                    tier.shortfall,
                                                )}{" "}
                                                to go
                                            </span>
                                        )}
                                    </span>
                                </span>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    className="shrink-0"
                                    aria-label={`Set goal for ${tier.region} ${cabinLabel}`}
                                    onClick={() =>
                                        onSetGoal({
                                            name: `${tier.region} ${cabinLabel}${paxSuffix}`,
                                            target_airline: airlineCode,
                                            target_miles: tier.requiredMiles,
                                            owner_id: isHousehold
                                                ? null
                                                : (activeMemberId ?? null),
                                            notes: `${airlineLabel} ${tripLabel} Saver (${tier.sampleRoutes})`,
                                        })
                                    }
                                >
                                    Set Goal
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            </Card>

            {tiers.length > FEATURED_COUNT && (
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAll((v) => !v)}
                    aria-expanded={showAll}
                    className="w-full"
                >
                    {showAll ? "Show less" : `Show all (${tiers.length})`}
                </Button>
            )}
        </section>
    );
}
