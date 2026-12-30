/**
 * GoalCard Component
 * One goal on the household Roadmap, as a slim row:
 * - Ring with the emoji inside, title and one figure (see `goalFigure.ts`)
 * - A badge only when the goal needs attention (Short, Paid for?)
 * Tapping the row opens the goal's sheet (see `GoalSheet`).
 */

import { ChevronRight } from "lucide-react";
import type { RoadmapGoalResult } from "../../lib/roadmap";
import { TruncatedText } from "../ui/TruncatedText";
import { ProgressRing } from "../ui/ProgressRing";
import { Badge } from "../ui/Badge";
import { AvatarDot } from "../ui/AvatarDot";
import type {
    SavingsGoal,
    Expense,
    HouseholdMember,
} from "../../types/finance";
import { GoalFigureText } from "./GoalFigureText";
import { getGoalView, type GoalShare } from "./goalView";

export interface GoalCardProps {
    goal: SavingsGoal;
    /** This goal on the Roadmap; absent once the goal is Done. */
    plan?: RoadmapGoalResult;
    linkedExpenses?: Expense[];
    onOpen?: (goal: SavingsGoal) => void;
    /** Deep-linked: rings the row. */
    isHighlighted?: boolean;
    className?: string;
    /** Household view: the owner of an individual goal, shown beside the title. */
    owner?: HouseholdMember | null;
    /** Household members, so the owner's avatar renders outside providers. */
    members?: readonly HouseholdMember[];
    /** Member view of a household goal: the member's share. */
    share?: GoalShare;
}

export function GoalCard({
    goal,
    plan,
    linkedExpenses = [],
    onOpen,
    isHighlighted = false,
    className = "",
    owner = null,
    members,
    share,
}: GoalCardProps) {
    const { badge, figure } = getGoalView(goal, plan, linkedExpenses, share);

    return (
        <div
            id={`goal-card-${goal.id}`}
            data-testid={`goal-card-${goal.id}`}
            className={`relative flex min-h-16 items-center gap-3 py-2.5 transition-press active:scale-[0.99] ${className}`}
        >
            {isHighlighted && (
                <div
                    data-testid="goal-card-highlight-ring"
                    className="pointer-events-none absolute -inset-x-2 inset-y-1 z-10 animate-pulse rounded-2xl ring-4 ring-amber-400 dark:ring-amber-300"
                    aria-hidden="true"
                />
            )}
            <ProgressRing
                value={figure.ringPct}
                max={100}
                size={44}
                strokeWidth={4}
                tone={figure.ringTone}
                aria-label={`${goal.title}, ${figure.label}`}
                centerContent={
                    <span aria-hidden="true" className="text-lg">
                        {goal.emoji || "🎯"}
                    </span>
                }
            />
            <div className="min-w-0 flex-1">
                <h3 className="min-w-0 text-sm font-bold text-(--text-ink)">
                    {/* The whole row is this button's tap area */}
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => onOpen?.(goal)}
                        className="flex w-full min-w-0 cursor-pointer text-left after:absolute after:inset-0 after:content-['']"
                    >
                        <span className="relative z-1 flex min-w-0">
                            <TruncatedText text={goal.title} clickThrough />
                        </span>
                    </button>
                </h3>
                <GoalFigureText figure={figure} />
            </div>
            {owner && (
                <AvatarDot
                    member={owner}
                    members={members}
                    name={owner.display_name}
                    ariaLabel={`${owner.display_name}'s goal`}
                    size="sm"
                    className="shrink-0"
                />
            )}
            {badge && (
                <Badge variant={badge.variant} size="sm" className="shrink-0">
                    {badge.label}
                </Badge>
            )}
            <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-(--text-muted)"
                strokeWidth={2.5}
            />
        </div>
    );
}

export default GoalCard;
