import { useMemo, useState } from "react";
import { Plane, Target, Users } from "lucide-react";
import type { Perspective } from "../../../types/finance";
import {
    AWARD_CHART_DISCLAIMER,
    AWARD_CHART_LAST_UPDATED,
    evaluateRedemptionTiers,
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

export function MilesRedemptionEstimator({
    airlineCode,
    convertibleMiles,
    perspective,
    activeMemberId,
    onSetGoal,
}: MilesRedemptionEstimatorProps) {
    const [tripType, setTripType] = useState<TripType>("round_trip");
    const [passengers, setPassengers] = useState<"1" | "2">("1");

    const effectivePassengers: 1 | 2 =
        perspective === "household" && passengers === "2" ? 2 : 1;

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

    if (tiers.length === 0) return null;

    const airlineLabel = getAirlineLabel(airlineCode);

    return (
        <section className="space-y-3" data-testid="miles-redemption-estimator">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold font-display text-(--text-ink)">
                        Flight Estimates
                    </h2>
                    <Badge
                        variant="mint"
                        size="sm"
                        className="whitespace-nowrap"
                    >
                        {unlockedCount} unlocked
                    </Badge>
                    <Badge
                        variant="slate"
                        size="sm"
                        className="whitespace-nowrap"
                    >
                        Chart {AWARD_CHART_LAST_UPDATED}
                    </Badge>
                    <TooltipPopover
                        title="Award Chart Benchmark"
                        ariaLabel="Award chart disclaimer"
                    >
                        <p className="text-xs leading-relaxed">
                            {AWARD_CHART_DISCLAIMER}
                        </p>
                    </TooltipPopover>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <SegmentedToggle<TripType>
                        label="Trip type"
                        value={tripType}
                        onChange={setTripType}
                        options={[
                            {
                                value: "round_trip",
                                label: "Round-Trip",
                                content: <span>Round-Trip</span>,
                            },
                            {
                                value: "one_way",
                                label: "One-Way",
                                content: <span>One-Way</span>,
                            },
                        ]}
                    />

                    {perspective === "household" && (
                        <SegmentedToggle<"1" | "2">
                            label="Passengers"
                            value={passengers}
                            onChange={setPassengers}
                            options={[
                                {
                                    value: "1",
                                    label: "1 Passenger",
                                    content: (
                                        <>
                                            <Users className="h-3.5 w-3.5" />
                                            <span>1 Pax</span>
                                        </>
                                    ),
                                },
                                {
                                    value: "2",
                                    label: "2 Passengers",
                                    content: (
                                        <>
                                            <Users className="h-3.5 w-3.5" />
                                            <span>2 Pax</span>
                                        </>
                                    ),
                                },
                            ]}
                        />
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {tiers.map((tier) => {
                    const cabinLabel =
                        tier.cabin === "business" ? "Business" : "Economy";
                    const tripLabel =
                        tripType === "round_trip" ? "Round-trip" : "One-way";
                    const paxSuffix = effectivePassengers === 2 ? " for 2" : "";

                    return (
                        <Card
                            key={tier.id}
                            variant={tier.unlocked ? "mint" : "white"}
                            elevation="sm"
                            padding="md"
                            data-testid={`redemption-tier-${tier.id}`}
                            className="flex flex-col justify-between gap-3"
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <Plane className="h-3.5 w-3.5 shrink-0 text-(--text-muted)" />
                                            <TruncatedText
                                                text={tier.region}
                                                className="font-bold text-sm text-(--text-ink) font-display"
                                            />
                                        </div>
                                        <p className="text-xs text-(--text-muted) truncate mt-0.5">
                                            {tier.sampleRoutes}
                                        </p>
                                    </div>
                                    <Badge
                                        variant={
                                            tier.cabin === "business"
                                                ? "lilac"
                                                : "slate"
                                        }
                                        size="sm"
                                        className="shrink-0"
                                    >
                                        {cabinLabel}
                                    </Badge>
                                </div>
                            </div>

                            <div className="flex items-end justify-between gap-2">
                                <div>
                                    <div className="text-lg font-black font-display tracking-tight text-(--text-ink) tabular-nums">
                                        {formatMilesCount(tier.requiredMiles)}
                                    </div>
                                    <div className="text-[11px] font-bold text-(--text-muted)">
                                        {tier.unlocked ? (
                                            <span className="text-emerald-700 dark:text-(--pastel-mint)">
                                                Unlocked
                                            </span>
                                        ) : (
                                            <span className="tabular-nums">
                                                Need{" "}
                                                {formatMilesCount(
                                                    tier.shortfall,
                                                )}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <Button
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={
                                        <Target className="h-3.5 w-3.5" />
                                    }
                                    onClick={() =>
                                        onSetGoal({
                                            name: `${tier.region} ${cabinLabel}${paxSuffix}`,
                                            target_airline: airlineCode,
                                            target_miles: tier.requiredMiles,
                                            owner_id:
                                                perspective === "household"
                                                    ? null
                                                    : (activeMemberId ?? null),
                                            notes: `${airlineLabel} ${tripLabel} Saver (${tier.sampleRoutes})`,
                                        })
                                    }
                                >
                                    Set Goal
                                </Button>
                            </div>
                        </Card>
                    );
                })}
            </div>

            <p className="text-xs text-(--text-muted)">
                {AWARD_CHART_DISCLAIMER}
            </p>
        </section>
    );
}
