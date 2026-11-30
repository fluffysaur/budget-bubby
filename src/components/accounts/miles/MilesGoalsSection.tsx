import { useMemo } from "react";
import { Pencil, Plus, Target, Trash2 } from "lucide-react";
import type {
    HouseholdMember,
    MilesGoal,
    MilesPool,
    Perspective,
} from "../../../types/finance";
import {
    calculateMilesGoalProgress,
    formatMilesCount,
    type AirlineOverviewRow,
} from "../../../lib/milesMath";
import { evaluateRedemptionTiers } from "../../../lib/milesAwardCharts";
import { formatMilesCompact } from "../../../lib/milesFormat";
import { getAirlineLabel } from "../../../lib/milesPresets";
import {
    Badge,
    Button,
    Card,
    EmptyStateCard,
    StackedBar,
    TooltipPopover,
    TruncatedText,
} from "../../ui";
import type { MilesGoalDraft } from "./AddEditMilesGoalModal";

export interface MilesGoalsSectionProps {
    goals: MilesGoal[];
    allPools: MilesPool[];
    members: HouseholdMember[];
    perspective: Perspective;
    activeMemberId?: string;
    /** Best airline by convertible miles; drives the empty-state suggestion. */
    bestRow?: AirlineOverviewRow | null;
    onAddGoal: () => void;
    onSuggestGoal: (draft: MilesGoalDraft) => void;
    onEditGoal: (goal: MilesGoal) => void;
    onDeleteGoal: (goal: MilesGoal) => void;
}

export function MilesGoalsSection({
    goals,
    allPools,
    members,
    perspective,
    activeMemberId,
    bestRow = null,
    onAddGoal,
    onSuggestGoal,
    onEditGoal,
    onDeleteGoal,
}: MilesGoalsSectionProps) {
    const suggestion = useMemo(() => {
        if (!bestRow || bestRow.totalMiles <= 0) return null;
        const unlocked = evaluateRedemptionTiers(
            bestRow.airlineCode,
            bestRow.totalMiles,
            { tripType: "round_trip", passengers: 1 },
        ).filter((t) => t.unlocked);
        if (unlocked.length === 0) return null;
        const tier = unlocked.reduce((best, t) =>
            t.requiredMiles > best.requiredMiles ? t : best,
        );
        const cabinLabel = tier.cabin === "business" ? "Business" : "Economy";
        const destination = tier.sampleRoutes.split(" / ")[0];
        const airlineLabel = getAirlineLabel(bestRow.airlineCode);
        return {
            text: `Your ${formatMilesCompact(bestRow.totalMiles)} ${airlineLabel} covers ${destination} ${cabinLabel} return.`,
            draft: {
                name: `${tier.region} ${cabinLabel}`,
                target_airline: bestRow.airlineCode,
                target_miles: tier.requiredMiles,
                owner_id:
                    perspective === "household"
                        ? null
                        : (activeMemberId ?? null),
                notes: `${airlineLabel} Round-trip Saver (${tier.sampleRoutes})`,
            } satisfies MilesGoalDraft,
        };
    }, [bestRow, perspective, activeMemberId]);

    return (
        <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-base font-bold font-display text-(--text-ink)">
                        Goals
                    </h2>
                    <Badge variant="lilac" size="sm">
                        {goals.length}
                    </Badge>
                </div>
                {goals.length > 0 && (
                    <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={onAddGoal}
                    >
                        Add Goal
                    </Button>
                )}
            </div>

            {goals.length === 0 ? (
                <EmptyStateCard
                    compact
                    icon={<Target className="h-5 w-5" />}
                    title={suggestion ? "Plan Trip" : "No Goals"}
                    description={
                        suggestion
                            ? suggestion.text
                            : "Set a miles goal for your next flight."
                    }
                    action={
                        suggestion ? (
                            <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<Target className="h-3.5 w-3.5" />}
                                onClick={() => onSuggestGoal(suggestion.draft)}
                            >
                                Set Goal
                            </Button>
                        ) : (
                            <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<Plus className="h-3.5 w-3.5" />}
                                onClick={onAddGoal}
                            >
                                Add Goal
                            </Button>
                        )
                    }
                />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {goals.map((goal) => {
                        const progress = calculateMilesGoalProgress(
                            goal,
                            allPools,
                        );
                        const ownerName = goal.owner_id
                            ? members.find((m) => m.id === goal.owner_id)
                                  ?.display_name
                            : null;
                        const direct = Math.min(
                            progress.directMiles,
                            progress.targetMiles,
                        );
                        const bank = Math.min(
                            progress.bankConvertibleMiles,
                            progress.targetMiles - direct,
                        );

                        return (
                            <Card
                                key={goal.id}
                                variant="white"
                                elevation="sm"
                                padding="md"
                                data-testid={`miles-goal-card-${goal.id}`}
                                className="space-y-2.5"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <TruncatedText
                                            text={goal.name}
                                            className="font-bold text-sm text-(--text-ink) font-display"
                                        />
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <Badge variant="lilac" size="sm">
                                                {getAirlineLabel(
                                                    goal.target_airline,
                                                )}
                                            </Badge>
                                            <Badge variant="slate" size="sm">
                                                {ownerName ?? "Household"}
                                            </Badge>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                        <TooltipPopover
                                            title={goal.name}
                                            ariaLabel={`${goal.name} progress details`}
                                        >
                                            <div className="space-y-1 text-xs">
                                                <div>
                                                    Direct:{" "}
                                                    <span className="font-bold">
                                                        {formatMilesCount(
                                                            progress.directMiles,
                                                        )}
                                                    </span>
                                                </div>
                                                <div>
                                                    From transfers:{" "}
                                                    <span className="font-bold">
                                                        {formatMilesCount(
                                                            progress.bankConvertibleMiles,
                                                        )}
                                                    </span>
                                                </div>
                                                <div>
                                                    Target:{" "}
                                                    <span className="font-bold">
                                                        {formatMilesCount(
                                                            progress.targetMiles,
                                                        )}
                                                    </span>
                                                </div>
                                                {goal.target_date && (
                                                    <div>
                                                        Date:{" "}
                                                        <span className="font-bold">
                                                            {goal.target_date}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </TooltipPopover>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={`Edit ${goal.name}`}
                                            onClick={() => onEditGoal(goal)}
                                        >
                                            <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={`Delete ${goal.name}`}
                                            onClick={() => onDeleteGoal(goal)}
                                        >
                                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                                        </Button>
                                    </div>
                                </div>

                                <StackedBar
                                    size="md"
                                    total={progress.targetMiles}
                                    ariaLabel={`${goal.name} miles progress`}
                                    segments={[
                                        {
                                            id: "direct",
                                            label: "Direct",
                                            value: direct,
                                            tone: "lilac",
                                        },
                                        {
                                            id: "bank",
                                            label: "From transfers",
                                            value: bank,
                                            tone: "butter",
                                        },
                                    ]}
                                />

                                <div className="flex items-center justify-between gap-2 text-sm">
                                    {progress.isAchieved ? (
                                        <Badge variant="ok" size="sm">
                                            Ready
                                        </Badge>
                                    ) : (
                                        <span className="font-black font-display tabular-nums text-(--text-ink)">
                                            {formatMilesCompact(
                                                progress.remainingMiles,
                                            )}{" "}
                                            to go
                                        </span>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
