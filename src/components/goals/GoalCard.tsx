/**
 * GoalCard Component
 * One goal on the household Roadmap, as a compact row:
 * - Ring with the emoji inside, title and one figure (see `goalFigure.ts`)
 * - A badge only when the goal needs attention (Short, Paid for?)
 * Tapping the row opens the date, breakdown, linked spends (tap one to edit or
 * delete it) and the Spend, Done / Reopen and Edit actions.
 */

import { useId, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import {
    Calendar,
    Pencil,
    Plus,
    Receipt,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    CheckCircle2,
    RotateCcw,
} from "lucide-react";
import {
    ceilToDollar,
    formatSGD,
    formatSGDEstimate,
    formatSGDTarget,
} from "../../lib/currency";
import {
    formatDisplayMonth,
    formatDisplayDate,
    formatShortMonth,
} from "../../lib/dateUtils";
import { getGoalFigure } from "../../lib/goalFigure";
import { collapse } from "../../lib/motion";
import type { RoadmapGoalResult } from "../../lib/roadmap";
import { TruncatedText } from "../ui/TruncatedText";
import { ProgressRing } from "../ui/ProgressRing";
import { Badge, type BadgeVariant } from "../ui/Badge";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { AvatarDot } from "../ui/AvatarDot";
import type {
    SavingsGoal,
    Expense,
    HouseholdMember,
} from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { useMoneyMask } from "../../hooks/useMoneyMask";

export interface GoalCardProps {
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
    /** Deep-linked: opens the row and rings it. */
    isHighlighted?: boolean;
    className?: string;
    /** Household view: the owner of an individual goal, shown beside the title. */
    owner?: HouseholdMember | null;
    /** Household members, so the owner's avatar renders outside providers. */
    members?: readonly HouseholdMember[];
    /**
     * Member view of a household goal: the member's share. The amounts shown
     * are scaled to this share and a caption names the household target.
     */
    share?: { pct: number; householdTarget: number; spent: number };
}

/** Only goals that need attention get a badge. */
const ATTENTION_BADGES: Partial<
    Record<
        RoadmapGoalResult["status"],
        { label: string; variant: BadgeVariant }
    >
> = {
    short: { label: "Short", variant: "over" },
    overdue: { label: "Paid for?", variant: "due" },
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function GoalCard({
    goal,
    plan,
    linkedExpenses = [],
    onEdit,
    onSpendFromGoal,
    onEditSpend,
    onMarkDone,
    onReopen,
    onMatchTargetToSpend,
    isHighlighted = false,
    className = "",
    owner = null,
    members,
    share,
}: GoalCardProps) {
    const mask = useMoneyMask();
    const detailsId = useId();
    const [isOpen, setIsOpen] = useState<boolean>(isHighlighted);
    const [wasHighlighted, setWasHighlighted] =
        useState<boolean>(isHighlighted);
    if (isHighlighted !== wasHighlighted) {
        setWasHighlighted(isHighlighted);
        // Stays open once the highlight fades
        if (isHighlighted) setIsOpen(true);
    }
    const [showExpenses, setShowExpenses] = useState<boolean>(true);
    const [isMatchingSpend, setIsMatchingSpend] = useState<boolean>(false);

    const isDone = goal.status === "achieved" || !plan;
    const status = isDone ? null : plan.status;
    const badge = status ? ATTENTION_BADGES[status] : undefined;

    const targetAmount = share
        ? round2(Math.max(0, share.householdTarget) * (share.pct / 100))
        : round2(Math.max(0, goal.target_amount));
    const linkedSpend = round2(
        linkedExpenses.reduce((sum, e) => sum + e.amount, 0),
    );
    const goalSpend = share ? round2(share.spent) : linkedSpend;
    const canMatchTargetToSpend =
        !share && isDone && goalSpend > 0 && goalSpend < targetAmount;

    const handleMatchTargetToSpend = async () => {
        if (!onMatchTargetToSpend || isMatchingSpend) return;
        setIsMatchingSpend(true);
        try {
            await onMatchTargetToSpend(goal, goalSpend);
        } finally {
            setIsMatchingSpend(false);
        }
    };
    const coveredToday = plan?.fundedToday ?? 0;
    const figure = getGoalFigure(
        targetAmount,
        goalSpend,
        isDone ? null : plan,
    );
    const isShort = status === "short";

    return (
        <div
            id={`goal-card-${goal.id}`}
            data-testid={`goal-card-${goal.id}`}
            className={`relative rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) shadow-cute transition-colors ${className}`}
        >
            {isHighlighted && (
                <div
                    data-testid="goal-card-highlight-ring"
                    className="pointer-events-none absolute -inset-1 rounded-2xl ring-4 ring-amber-400 dark:ring-amber-300 animate-pulse transition-opacity duration-500 z-10"
                    aria-hidden="true"
                />
            )}
            {/* Row: the whole of it is the title button's tap area */}
            <div className="relative flex items-center gap-3 p-3.5">
                <ProgressRing
                    value={figure.ringPct}
                    max={100}
                    size={56}
                    strokeWidth={6}
                    tone={figure.ringTone}
                    aria-label={`${goal.title}, ${figure.label}`}
                    centerContent={
                        <span aria-hidden="true" className="text-xl">
                            {goal.emoji || "🎯"}
                        </span>
                    }
                />
                <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="min-w-0 font-display text-base font-extrabold text-(--text-ink)">
                            <button
                                type="button"
                                onClick={() => setIsOpen((prev) => !prev)}
                                aria-expanded={isOpen}
                                aria-controls={isOpen ? detailsId : undefined}
                                className="flex w-full min-w-0 cursor-pointer text-left after:absolute after:inset-0 after:rounded-2xl after:content-['']"
                            >
                                {isOpen ? (
                                    <span className="min-w-0 wrap-break-word">
                                        {goal.title}
                                    </span>
                                ) : (
                                    <span className="relative z-1 flex min-w-0">
                                        <TruncatedText
                                            text={goal.title}
                                            clickThrough
                                        />
                                    </span>
                                )}
                            </button>
                        </h3>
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
                            <Badge
                                variant={badge.variant}
                                size="sm"
                                className="shrink-0"
                            >
                                {badge.label}
                            </Badge>
                        )}
                    </div>
                    <p
                        data-testid="goal-figure"
                        className="flex flex-wrap items-baseline gap-x-1.5 text-xs font-bold text-(--text-muted)"
                    >
                        <CurrencyText
                            formatted={
                                figure.label === "target"
                                    ? formatSGDTarget(figure.amount)
                                    : formatSGD(figure.amount)
                            }
                            size="lg"
                            tone={
                                figure.label === "over" ? "negative" : "default"
                            }
                        />{" "}
                        <span>{figure.label}</span>
                    </p>
                </div>
                <ChevronRight
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 text-(--text-muted) transition-transform motion-reduce:transition-none ${
                        isOpen ? "rotate-90" : ""
                    }`}
                    strokeWidth={2.5}
                />
            </div>

            <AnimatePresence initial={false}>
                {isOpen && (
                    <m.div key="details" id={detailsId} {...collapse}>
                        <div className="space-y-3 px-3.5 pb-4">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-bold text-(--text-muted)">
                                <span className="inline-flex items-center gap-1.5 font-mono-num">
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
                                                </span>
                                                <span className="font-black">
                                                    {goal.buffer_months} mo
                                                </span>
                                            </>
                                        ) : (
                                            "Buffer"
                                        )}
                                    </Badge>
                                )}
                                {share && (
                                    <span data-testid="goal-share-caption">
                                        Your{" "}
                                        <span className="text-(--text-ink)">
                                            {share.pct}%
                                        </span>{" "}
                                        of{" "}
                                        <CurrencyText
                                            formatted={formatSGDTarget(
                                                round2(share.householdTarget),
                                            )}
                                        />
                                    </span>
                                )}
                            </div>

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
                                        formatted={formatSGDTarget(targetAmount)}
                                    />
                                    .
                                </Alert>
                            )}

                            <div className="grid grid-cols-2 gap-3 rounded-xl border border-(--border-subtle) bg-(--bg-card) p-3 text-xs">
                                <div>
                                    <span className="text-2xs font-bold text-(--text-muted) uppercase tracking-wider block">
                                        Target Amount
                                    </span>
                                    <span
                                        className="text-(--text-ink) font-bold mt-0.5 block truncate"
                                        title={mask(
                                            formatSGDTarget(targetAmount),
                                        )}
                                    >
                                        <CurrencyText
                                            formatted={formatSGDTarget(
                                                targetAmount,
                                            )}
                                            size="md"
                                        />
                                    </span>
                                </div>

                                <div>
                                    <span className="text-2xs font-bold text-(--text-muted) uppercase tracking-wider block">
                                        Covered Today
                                    </span>
                                    <span
                                        className="text-emerald-700 dark:text-emerald-400 font-bold mt-0.5 block truncate"
                                        title={mask(formatSGD(coveredToday))}
                                    >
                                        <CurrencyText
                                            amount={coveredToday}
                                            size="md"
                                        />
                                    </span>
                                </div>

                                <div>
                                    <span className="text-2xs font-bold text-(--text-muted) uppercase tracking-wider block">
                                        Goal Spend
                                    </span>
                                    <span
                                        className="text-purple-700 dark:text-purple-300 font-bold mt-0.5 block truncate"
                                        title={mask(formatSGD(goalSpend))}
                                    >
                                        <CurrencyText
                                            amount={goalSpend}
                                            size="md"
                                        />
                                    </span>
                                </div>

                                <div>
                                    <span className="text-2xs font-bold text-(--text-muted) uppercase tracking-wider block">
                                        Pace
                                    </span>
                                    <span
                                        className={`font-bold mt-0.5 block truncate ${
                                            isShort
                                                ? "text-rose-600 dark:text-rose-400"
                                                : "text-(--text-ink)"
                                        }`}
                                    >
                                        {isDone
                                            ? "Done"
                                            : isShort
                                              ? mask(
                                                    `Short ${formatSGDEstimate(ceilToDollar(plan?.shortPerMonth ?? 0))}/mo`,
                                                )
                                              : plan?.fillMonth
                                                ? `Fills ${formatShortMonth(plan.fillMonth)}`
                                                : "Covered"}
                                    </span>
                                </div>
                            </div>

                            {/* List of Linked Expenses Funded by This Goal */}
                            {linkedExpenses.length > 0 && (
                                <div className="border-t border-(--border-subtle) pt-3">
                                    <button
                                        type="button"
                                        onClick={() => setShowExpenses((prev) => !prev)}
                                        className="flex items-center justify-between w-full text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 cursor-pointer hover:text-purple-600 transition-colors"
                                    >
                                        <span className="flex items-center gap-1.5">
                                            <Receipt className="h-3.5 w-3.5 text-purple-500" />
                                            <span>Spends ({linkedExpenses.length})</span>
                                        </span>
                                        <span className="flex items-center gap-1.5 text-[11px] text-purple-600 dark:text-purple-400 font-mono">
                                            <span>
                                                <CurrencyText amount={linkedSpend} />
                                            </span>
                                            {showExpenses ? (
                                                <ChevronUp
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            ) : (
                                                <ChevronDown
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            )}
                                        </span>
                                    </button>

                                    {showExpenses && (
                                        <ul
                                            className="space-y-1.5 max-h-44 overflow-y-auto pr-1"
                                            data-testid={`linked-expenses-${goal.id}`}
                                        >
                                            {linkedExpenses.map((exp) => {
                                                const content = (
                                                    <>
                                                        <span className="flex flex-col min-w-0 flex-1 text-left">
                                                            <TruncatedText
                                                                text={exp.item}
                                                                clickThrough={Boolean(
                                                                    onEditSpend,
                                                                )}
                                                                className="font-semibold text-slate-800 dark:text-slate-200"
                                                            />
                                                            <span className="text-2xs text-(--text-faint)">
                                                                {formatDisplayDate(
                                                                    exp.date,
                                                                )}
                                                            </span>
                                                        </span>
                                                        <span className="text-purple-700 dark:text-purple-300 shrink-0">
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
                                                                className="flex w-full min-h-11 items-center gap-2 text-xs px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-(--pastel-lilac-light) active:translate-y-px transition-press cursor-pointer"
                                                            >
                                                                {content}
                                                                <ChevronRight
                                                                    aria-hidden="true"
                                                                    className="h-4 w-4 shrink-0 text-(--text-faint)"
                                                                    strokeWidth={2.5}
                                                                />
                                                            </button>
                                                        ) : (
                                                            <div className="flex items-center gap-2 text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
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

                            {/* Action Footer */}
                            <div className="flex items-center gap-2">
                                {/* Spend Button */}
                                <button
                                    type="button"
                                    onClick={() => onSpendFromGoal?.(goal)}
                                    aria-label={`+ Spend from ${goal.title}`}
                                    className="min-w-0 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-(--border-ink) bg-(--pastel-lilac) text-(--text-on-pastel) px-3 py-2 text-xs font-black shadow-cute-sm hover:bg-(--text-ink) hover:text-(--bg-cream) active:translate-x-0.5 active:translate-y-0.5 transition-press cursor-pointer whitespace-nowrap"
                                >
                                    <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                                    <span>Spend</span>
                                </button>

                                {/* Done / Reopen Button */}
                                {isDone ? (
                                    <button
                                        type="button"
                                        onClick={() => onReopen?.(goal)}
                                        aria-label={`Reopen ${goal.title}`}
                                        className="min-w-0 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-(--border-ink) bg-(--bg-canvas) text-(--text-ink) px-3 py-2 text-xs font-bold shadow-cute-sm hover:bg-(--pastel-butter-light) active:translate-x-0.5 active:translate-y-0.5 transition-press cursor-pointer whitespace-nowrap"
                                    >
                                        <RotateCcw
                                            className="h-3.5 w-3.5 shrink-0"
                                            strokeWidth={2.5}
                                        />
                                        <span>Reopen</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => onMarkDone?.(goal)}
                                        aria-label={`Mark ${goal.title} done`}
                                        className="min-w-0 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-(--border-ink) bg-(--pastel-mint-light) text-(--text-ink) px-3 py-2 text-xs font-bold shadow-cute-sm hover:bg-(--pastel-mint) hover:text-(--text-on-pastel) active:translate-x-0.5 active:translate-y-0.5 transition-press cursor-pointer whitespace-nowrap"
                                    >
                                        <CheckCircle2
                                            className="h-3.5 w-3.5 text-emerald-800 dark:text-current shrink-0"
                                            strokeWidth={2.5}
                                        />
                                        <span>Done</span>
                                    </button>
                                )}

                                {/* Edit Button (Icon-only) */}
                                <button
                                    type="button"
                                    onClick={() => onEdit?.(goal)}
                                    aria-label={`Edit ${goal.title}`}
                                    title={`Edit ${goal.title}`}
                                    className="relative inline-flex items-center justify-center rounded-xl after:absolute after:-inset-1.5 after:content-[''] border-2 border-(--border-ink) bg-(--bg-canvas) text-(--text-ink) p-2 text-xs font-bold shadow-cute-sm hover:bg-(--pastel-butter-light) active:translate-x-0.5 active:translate-y-0.5 transition-press cursor-pointer shrink-0"
                                >
                                    <Pencil className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                                </button>
                            </div>
                        </div>
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default GoalCard;
