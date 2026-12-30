/**
 * GoalSheet: everything about one goal. The figure, date, breakdown and linked
 * spends (tap one to edit or delete it), with Spend, Done / Reopen and Edit
 * pinned underneath.
 */

import { useState } from "react";
import {
    Calendar,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Pencil,
    Plus,
    Receipt,
    RotateCcw,
} from "lucide-react";
import {
    ceilToDollar,
    formatSGDEstimate,
    formatSGDTarget,
} from "../../lib/currency";
import {
    formatDisplayMonth,
    formatDisplayDate,
    formatShortMonth,
} from "../../lib/dateUtils";
import type { RoadmapGoalResult } from "../../lib/roadmap";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import { Alert } from "../ui/Alert";
import { AvatarDot } from "../ui/AvatarDot";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { DetailRows, DetailSheet } from "../ui/DetailSheet";
import { TruncatedText } from "../ui/TruncatedText";
import type {
    SavingsGoal,
    Expense,
    HouseholdMember,
} from "../../types/finance";
import { GoalFigureText } from "./GoalFigureText";
import { getGoalView, round2, type GoalShare } from "./goalView";

export interface GoalSheetProps {
    isOpen: boolean;
    onClose: () => void;
    goal: SavingsGoal;
    /** This goal on the Roadmap; absent once the goal is Done. */
    plan?: RoadmapGoalResult;
    linkedExpenses?: Expense[];
    onEdit?: (goal: SavingsGoal) => void;
    onSpendFromGoal?: (goal: SavingsGoal) => void;
    /** Tap a Spends row: open that expense to edit or delete it. */
    onEditSpend?: (expense: Expense) => void;
    onMarkDone?: (goal: SavingsGoal) => void;
    onReopen?: (goal: SavingsGoal) => void;
    onMatchTargetToSpend?: (
        goal: SavingsGoal,
        actualSpend: number,
    ) => void | Promise<void>;
    /** Household view: the owner of an individual goal. */
    owner?: HouseholdMember | null;
    members?: readonly HouseholdMember[];
    /** Member view of a household goal: the member's share. */
    share?: GoalShare;
    /** A failed Reopen, shown where it was tapped. */
    error?: string | null;
    onDismissError?: () => void;
}

export function GoalSheet({
    isOpen,
    onClose,
    goal,
    plan,
    linkedExpenses = [],
    onEdit,
    onSpendFromGoal,
    onEditSpend,
    onMarkDone,
    onReopen,
    onMatchTargetToSpend,
    owner = null,
    members,
    share,
    error,
    onDismissError,
}: GoalSheetProps) {
    const mask = useMoneyMask();
    const [showExpenses, setShowExpenses] = useState<boolean>(true);
    const [isMatchingSpend, setIsMatchingSpend] = useState<boolean>(false);

    const { isDone, status, targetAmount, linkedSpend, goalSpend, figure } =
        getGoalView(goal, plan, linkedExpenses, share);
    const canMatchTargetToSpend =
        !share && isDone && goalSpend > 0 && goalSpend < targetAmount;
    const isShort = status === "short";

    const handleMatchTargetToSpend = async () => {
        if (!onMatchTargetToSpend || isMatchingSpend) return;
        setIsMatchingSpend(true);
        try {
            await onMatchTargetToSpend(goal, goalSpend);
        } finally {
            setIsMatchingSpend(false);
        }
    };

    const pace = isDone
        ? "Done"
        : isShort
          ? mask(
                `Short ${formatSGDEstimate(ceilToDollar(plan?.shortPerMonth ?? 0))}/mo`,
            )
          : plan?.fillMonth
            ? `Fills ${formatShortMonth(plan.fillMonth)}`
            : "Covered";

    return (
        <DetailSheet
            isOpen={isOpen}
            onClose={onClose}
            title={goal.title}
            icon={<span aria-hidden="true">{goal.emoji || "🎯"}</span>}
            data-testid="goal-sheet"
            footer={
                <>
                    <Button
                        variant="primary"
                        className="min-h-11 min-w-0 flex-1"
                        aria-label={`+ Spend from ${goal.title}`}
                        leftIcon={
                            <Plus className="h-4 w-4" strokeWidth={2.5} />
                        }
                        onClick={() => onSpendFromGoal?.(goal)}
                    >
                        Spend
                    </Button>
                    {isDone ? (
                        <Button
                            variant="secondary"
                            className="min-h-11 min-w-0 flex-1"
                            aria-label={`Reopen ${goal.title}`}
                            leftIcon={
                                <RotateCcw
                                    className="h-4 w-4"
                                    strokeWidth={2.5}
                                />
                            }
                            onClick={() => onReopen?.(goal)}
                        >
                            Reopen
                        </Button>
                    ) : (
                        <Button
                            variant="secondary"
                            className="min-h-11 min-w-0 flex-1"
                            aria-label={`Mark ${goal.title} done`}
                            leftIcon={
                                <CheckCircle2
                                    className="h-4 w-4"
                                    strokeWidth={2.5}
                                />
                            }
                            onClick={() => onMarkDone?.(goal)}
                        >
                            Done
                        </Button>
                    )}
                    <Button
                        variant="outline"
                        size="icon-md"
                        className="shrink-0"
                        aria-label={`Edit ${goal.title}`}
                        title={`Edit ${goal.title}`}
                        onClick={() => onEdit?.(goal)}
                    >
                        <Pencil className="h-4 w-4" strokeWidth={2.5} />
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <GoalFigureText figure={figure} size="hero" />

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-(--text-muted)">
                    <span className="inline-flex items-center gap-1.5 font-num">
                        <Calendar
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={2.5}
                        />
                        {formatDisplayMonth(goal.target_date)}
                    </span>
                    {goal.goal_type === "buffer" && (
                        <Badge variant="mint" size="sm">
                            {goal.buffer_months ? (
                                <>
                                    <span className="font-medium opacity-75">
                                        Buffer
                                    </span>{" "}
                                    <span className="font-semibold">
                                        {goal.buffer_months} mo
                                    </span>
                                </>
                            ) : (
                                "Buffer"
                            )}
                        </Badge>
                    )}
                    {owner && (
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                            <AvatarDot
                                member={owner}
                                members={members}
                                name={owner.display_name}
                                ariaLabel={`${owner.display_name}'s goal`}
                                size="sm"
                                className="shrink-0"
                            />
                            <TruncatedText text={owner.display_name} />
                        </span>
                    )}
                    {share && (
                        <span data-testid="goal-share-caption">
                            Your{" "}
                            <span className="text-(--text-ink)">
                                {share.pct}%
                            </span>{" "}
                            of{" "}
                            <CurrencyText
                                className="font-semibold"
                                formatted={formatSGDTarget(
                                    round2(share.householdTarget),
                                )}
                            />
                        </span>
                    )}
                </div>

                {error && (
                    <Alert
                        variant="danger"
                        title="Couldn't reopen goal"
                        onClose={onDismissError}
                    >
                        {error}
                    </Alert>
                )}

                {status === "overdue" && onMarkDone && (
                    <Alert
                        variant="warning"
                        action={
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onMarkDone(goal)}
                            >
                                Mark Done
                            </Button>
                        }
                    >
                        Paid for? Mark it done.
                    </Alert>
                )}

                {canMatchTargetToSpend && onMatchTargetToSpend && (
                    <Alert
                        variant="info"
                        action={
                            <Button
                                size="sm"
                                variant="outline"
                                isLoading={isMatchingSpend}
                                onClick={handleMatchTargetToSpend}
                            >
                                Match Spend
                            </Button>
                        }
                    >
                        Spent <CurrencyText amount={goalSpend} /> of{" "}
                        <CurrencyText
                            className="font-semibold"
                            formatted={formatSGDTarget(targetAmount)}
                        />
                        .
                    </Alert>
                )}

                <DetailRows
                    rows={[
                        {
                            label: "Target Amount",
                            value: (
                                <CurrencyText
                                    formatted={formatSGDTarget(targetAmount)}
                                />
                            ),
                        },
                        {
                            label: "Covered Today",
                            value: (
                                <CurrencyText amount={plan?.fundedToday ?? 0} />
                            ),
                        },
                        {
                            label: "Goal Spend",
                            value: <CurrencyText amount={goalSpend} />,
                        },
                        {
                            label: "Pace",
                            value: (
                                <span
                                    className={
                                        isShort ? "text-(--tone-over-text)" : ""
                                    }
                                >
                                    {pace}
                                </span>
                            ),
                        },
                    ]}
                />

                {linkedExpenses.length > 0 && (
                    <div className="border-t border-(--border-subtle) pt-1">
                        <button
                            type="button"
                            aria-expanded={showExpenses}
                            onClick={() => setShowExpenses((prev) => !prev)}
                            className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-sm font-semibold text-(--text-ink)"
                        >
                            <span className="flex items-center gap-1.5">
                                <Receipt
                                    aria-hidden="true"
                                    className="h-4 w-4 text-(--text-muted)"
                                />
                                <span>Spends ({linkedExpenses.length})</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                                <CurrencyText amount={linkedSpend} />
                                {showExpenses ? (
                                    <ChevronUp
                                        aria-hidden="true"
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                ) : (
                                    <ChevronDown
                                        aria-hidden="true"
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                )}
                            </span>
                        </button>

                        {showExpenses && (
                            <ul
                                className="divide-y divide-(--border-subtle)"
                                data-testid={`linked-expenses-${goal.id}`}
                            >
                                {linkedExpenses.map((exp) => {
                                    const content = (
                                        <>
                                            <span className="flex min-w-0 flex-1 flex-col text-left">
                                                <TruncatedText
                                                    text={exp.item}
                                                    clickThrough={Boolean(
                                                        onEditSpend,
                                                    )}
                                                    className="font-semibold text-(--text-ink)"
                                                />
                                                <span className="text-2xs text-(--text-faint)">
                                                    {formatDisplayDate(
                                                        exp.date,
                                                    )}
                                                </span>
                                            </span>
                                            <span className="shrink-0 font-bold text-(--text-ink)">
                                                <CurrencyText
                                                    amount={exp.amount}
                                                />
                                            </span>
                                        </>
                                    );
                                    return (
                                        <li
                                            key={exp.id}
                                            data-testid={`linked-expense-item-${exp.id}`}
                                        >
                                            {onEditSpend ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onEditSpend(exp)
                                                    }
                                                    aria-label={`Edit ${exp.item}`}
                                                    className="flex min-h-14 w-full cursor-pointer items-center gap-2 py-2 text-xs transition-press active:scale-[0.99]"
                                                >
                                                    {content}
                                                    <ChevronRight
                                                        aria-hidden="true"
                                                        className="h-4 w-4 shrink-0 text-(--text-faint)"
                                                        strokeWidth={2.5}
                                                    />
                                                </button>
                                            ) : (
                                                <div className="flex min-h-14 items-center gap-2 py-2 text-xs">
                                                    {content}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        </DetailSheet>
    );
}

export default GoalSheet;
