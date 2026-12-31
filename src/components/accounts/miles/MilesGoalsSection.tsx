/**
 * The top goal's progress as one card; every goal, with add, edit and delete,
 * is in its sheet.
 */

import { useState } from "react";
import { ChevronRight, Pencil, Plus, Target, Trash2 } from "lucide-react";
import type {
    HouseholdMember,
    MilesGoal,
    MilesPool,
} from "../../../types/finance";
import {
    calculateMilesGoalProgress,
    formatMilesCount,
    type MilesGoalProgress,
} from "../../../lib/milesMath";
import { formatMilesCompact } from "../../../lib/milesFormat";
import { getAirlineLabel } from "../../../lib/milesPresets";
import {
    Badge,
    Button,
    Card,
    DetailSheet,
    EmptyStateCard,
    StackedBar,
    TooltipPopover,
    TruncatedText,
} from "../../ui";
import { StickerIcon } from "../../ui/stickers/StickerIcon";

export interface MilesGoalsSectionProps {
    goals: MilesGoal[];
    allPools: MilesPool[];
    members: HouseholdMember[];
    onAddGoal: () => void;
    onEditGoal: (goal: MilesGoal) => void;
    onDeleteGoal: (goal: MilesGoal) => void;
}

function GoalBar({
    name,
    progress,
}: {
    name: string;
    progress: MilesGoalProgress;
}) {
    const direct = Math.min(progress.directMiles, progress.targetMiles);
    const bank = Math.min(
        progress.bankConvertibleMiles,
        progress.targetMiles - direct,
    );
    return (
        <StackedBar
            size="md"
            total={progress.targetMiles}
            ariaLabel={`${name} miles progress`}
            segments={[
                { id: "direct", label: "Direct", value: direct, tone: "lilac" },
                {
                    id: "bank",
                    label: "From transfers",
                    value: bank,
                    tone: "butter",
                },
            ]}
        />
    );
}

function toGoText(progress: MilesGoalProgress): string {
    return progress.isAchieved
        ? "Ready"
        : `${formatMilesCompact(progress.remainingMiles)} to go`;
}

function ToGo({ progress }: { progress: MilesGoalProgress }) {
    return progress.isAchieved ? (
        <Badge variant="ok" size="sm">
            Ready
        </Badge>
    ) : (
        <span className="text-sm font-bold font-display tabular-nums text-(--text-ink)">
            {toGoText(progress)}
        </span>
    );
}

export function MilesGoalsSection({
    goals,
    allPools,
    members,
    onAddGoal,
    onEditGoal,
    onDeleteGoal,
}: MilesGoalsSectionProps) {
    const [isOpen, setIsOpen] = useState(false);
    const ownerLabel = (goal: MilesGoal) =>
        (goal.owner_id
            ? members.find((m) => m.id === goal.owner_id)?.display_name
            : null) ?? "Household";
    const badges = (goal: MilesGoal) => (
        <span className="flex flex-wrap items-center gap-1.5">
            <Badge variant="lilac" size="sm">
                {getAirlineLabel(goal.target_airline)}
            </Badge>
            <Badge variant="slate" size="sm">
                {ownerLabel(goal)}
            </Badge>
        </span>
    );

    const top = goals[0];
    const topProgress = top ? calculateMilesGoalProgress(top, allPools) : null;

    return (
        <>
            {top && topProgress ? (
                <Card padding="none">
                    <button
                        type="button"
                        onClick={() => setIsOpen(true)}
                        aria-label={`Goals, ${top.name}, ${toGoText(topProgress)}`}
                        data-testid="miles-top-goal"
                        className="block w-full cursor-pointer space-y-2.5 p-4 text-left transition-press active:scale-[0.99] sm:p-5"
                    >
                        <span className="flex items-center gap-2">
                            <span className="min-w-0 flex-1">
                                <TruncatedText
                                    text={top.name}
                                    clickThrough
                                    className="font-display text-sm font-semibold text-(--text-ink)"
                                />
                            </span>
                            {goals.length > 1 && (
                                <span className="shrink-0 text-xs font-medium text-(--text-muted)">
                                    +{goals.length - 1} more
                                </span>
                            )}
                            <ChevronRight
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 text-(--text-muted)"
                            />
                        </span>
                        {badges(top)}
                        <span className="block">
                            <GoalBar name={top.name} progress={topProgress} />
                        </span>
                        <span className="block">
                            <ToGo progress={topProgress} />
                        </span>
                    </button>
                </Card>
            ) : (
                <EmptyStateCard
                    compact
                    illustration={
                        <StickerIcon icon={Target} className="h-14 w-14" />
                    }
                    title="No Goals"
                    description="Set a miles goal for your next flight."
                    action={
                        <Button
                            variant="primary"
                            size="md"
                            leftIcon={<Plus className="h-3.5 w-3.5" />}
                            onClick={onAddGoal}
                        >
                            Add Goal
                        </Button>
                    }
                />
            )}

            <DetailSheet
                isOpen={isOpen && goals.length > 0}
                onClose={() => setIsOpen(false)}
                title="Goals"
                icon={<Target className="h-5 w-5" strokeWidth={2.5} />}
                footer={
                    <Button
                        variant="primary"
                        size="lg"
                        className="w-full"
                        leftIcon={<Plus className="h-4 w-4" />}
                        onClick={onAddGoal}
                    >
                        Add Goal
                    </Button>
                }
            >
                <ul className="divide-y divide-(--border-subtle)">
                    {goals.map((goal) => {
                        const progress = calculateMilesGoalProgress(
                            goal,
                            allPools,
                        );
                        return (
                            <li
                                key={goal.id}
                                data-testid={`miles-goal-card-${goal.id}`}
                                className="space-y-2.5 py-3"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <TruncatedText
                                            text={goal.name}
                                            className="font-semibold text-sm text-(--text-ink) font-display"
                                        />
                                        {badges(goal)}
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                        <TooltipPopover
                                            title={goal.name}
                                            ariaLabel={`${goal.name} progress details`}
                                        >
                                            <div className="space-y-1 text-xs">
                                                <div>
                                                    Direct:{" "}
                                                    <span className="font-semibold">
                                                        {formatMilesCount(
                                                            progress.directMiles,
                                                        )}
                                                    </span>
                                                </div>
                                                <div>
                                                    From transfers:{" "}
                                                    <span className="font-semibold">
                                                        {formatMilesCount(
                                                            progress.bankConvertibleMiles,
                                                        )}
                                                    </span>
                                                </div>
                                                <div>
                                                    Target:{" "}
                                                    <span className="font-semibold">
                                                        {formatMilesCount(
                                                            progress.targetMiles,
                                                        )}
                                                    </span>
                                                </div>
                                                {goal.target_date && (
                                                    <div>
                                                        Date:{" "}
                                                        <span className="font-semibold">
                                                            {goal.target_date}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </TooltipPopover>
                                        <Button
                                            variant="ghost"
                                            size="icon-md"
                                            aria-label={`Edit ${goal.name}`}
                                            onClick={() => onEditGoal(goal)}
                                        >
                                            <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon-md"
                                            aria-label={`Delete ${goal.name}`}
                                            onClick={() => onDeleteGoal(goal)}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>

                                <GoalBar name={goal.name} progress={progress} />
                                <ToGo progress={progress} />
                            </li>
                        );
                    })}
                </ul>
            </DetailSheet>
        </>
    );
}
