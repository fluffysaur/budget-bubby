/**
 * GoalsPage Component
 * The household Roadmap and its goals:
 * - Total saved toward the active goals, from the Roadmap
 * - RoadmapSummary: the verdict, opening the Roadmap or projection in a sheet
 * - Filter tabs: Active, Done, All
 * - Slim goal rows, each opening a GoalSheet
 * - AddEditGoalModal for creating/updating goals; Mark done / Reopen
 * - Tap a goal spend to edit, move or delete it
 */

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Target } from "lucide-react";
import { useHousehold } from "../context/HouseholdContext";
import {
    PageHeader,
    Button,
    ConfirmModal,
    GoalsSkeleton,
    EmptyStateCard,
    SegmentedTabs,
    QueryErrorAlert,
    Alert,
    Card,
    CurrencyText,
    MeterBar,
    Skeleton,
} from "../components/ui";
import { useRecurringItemsQuery } from "../hooks/finance/budget";
import { useCategoriesQuery } from "../hooks/finance/categories";
import { useExpensesQuery } from "../hooks/finance/expenses";
import { useGoalsQuery, useUpdateGoalMutation } from "../hooks/finance/goals";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { financeService } from "../services/financeService";
import { useRoadmap } from "../hooks/useRoadmap";
import { useGoalsFunded, type GoalsFundedState } from "../hooks/useGoalsFunded";
import { applyTrimTradeOff } from "../lib/roadmap";
import { sortGoalsByDate } from "../lib/roadmap/goalSettings";
import { addMonths } from "../lib/dateUtils";
import { formatSGDTarget } from "../lib/currency";
import { feedback } from "../lib/delight/feedback";
import { emitAppEvent } from "../lib/appEvents";
import { GoalCard } from "../components/goals/GoalCard";
import { GoalSheet } from "../components/goals/GoalSheet";
import { AddEditGoalModal } from "../components/goals/AddEditGoalModal";
import { RoadmapSummary } from "../components/roadmap/RoadmapSummary";
import { ExpenseFormModal } from "../components/expenses/ExpenseFormModal";
import { DeleteExpenseModal } from "../components/expenses/DeleteExpenseModal";
import { goalVisibleToMember, memberGoalShare } from "../lib/goalShares";
import type { SavingsGoal, Expense } from "../types/finance";
import { m, AnimatePresence } from "motion/react";
import { listItem } from "../lib/motion";
import { StickerIcon } from "../components/ui/stickers/StickerIcon";

export interface GoalsPageProps {
    className?: string;
    embedded?: boolean;
}

type GoalFilterTab = "in_progress" | "achieved" | "all";

/** Total saved toward the active goals, on the Roadmap's terms. */
function GoalsHero({ funded }: { funded: GoalsFundedState }) {
    if (funded.status === "none") return null;
    if (funded.status === "loading") {
        return (
            <div aria-hidden="true" className="px-0.5 py-1">
                <Skeleton className="h-[38px] w-48 max-w-full sm:h-[46px]" />
                <Skeleton className="mt-0.5 h-5 w-32" />
                <Skeleton className="mt-3 h-2.5 w-full rounded-full" />
            </div>
        );
    }
    return (
        <div data-testid="goals-hero" className="px-0.5 py-1">
            <div className="@container text-(--text-ink)">
                <CurrencyText amount={funded.saved} size="page" />
            </div>
            <p className="mt-0.5 text-sm font-medium text-(--text-muted)">
                Saved of{" "}
                <CurrencyText
                    className="font-semibold"
                    formatted={formatSGDTarget(funded.target)}
                />
            </p>
            <MeterBar
                value={funded.saved}
                max={funded.target}
                tone="ok"
                className="mt-3"
                aria-label="Goals saved"
            />
        </div>
    );
}

/** A tab's count, quiet enough for the slim filter. */
const tabCount = (count: number) => (
    <span className="font-num text-2xs font-bold opacity-70">{count}</span>
);

export function GoalsPage({
    className = "",
    embedded = false,
}: GoalsPageProps) {
    const {
        perspective,
        setPerspective,
        activeMember,
        overview,
        members: ctxMembers,
    } = useHousehold();
    const { invalidateGoals, invalidateExpenses, invalidateBudget } =
        useInvalidateFinance();

    // Cached TanStack Queries
    const {
        data: goalsData,
        isLoading: goalsLoading,
        isError: goalsIsError,
        error: goalsError,
        refetch: refetchGoals,
    } = useGoalsQuery();
    const roadmap = useRoadmap();
    const funded = useGoalsFunded(roadmap);
    const updateGoalMutation = useUpdateGoalMutation();
    const { data: expensesData } = useExpensesQuery();
    const { data: categoriesData } = useCategoriesQuery();
    const { data: recurringData } = useRecurringItemsQuery();

    const [searchParams, setSearchParams] = useSearchParams();
    const targetGoalId = searchParams.get("goalId");

    const goals = useMemo(() => goalsData || [], [goalsData]);
    const expenses = useMemo(() => expensesData || [], [expensesData]);
    const categories = useMemo(() => categoriesData || [], [categoriesData]);
    const isLoading = goalsLoading && !goalsData;
    const [activeTab, setActiveTab] = useState<GoalFilterTab>("in_progress");
    const [highlightedGoalId, setHighlightedGoalId] = useState<string | null>(
        null,
    );
    const [actionError, setActionError] = useState<string | null>(null);
    // The id outlives the sheet, so its content stays while it slides away
    const [sheetGoalId, setSheetGoalId] = useState<string | null>(null);
    const [isSheetOpen, setIsSheetOpen] = useState<boolean>(false);

    const processedGoalIdRef = useRef<string | null>(null);
    const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
        null,
    );

    // Modal states
    const [isAddEditOpen, setIsAddEditOpen] = useState<boolean>(false);
    const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
    const [doneGoal, setDoneGoal] = useState<SavingsGoal | null>(null);
    const [matchSpendOnDone, setMatchSpendOnDone] = useState<boolean>(false);
    const [isSpendOpen, setIsSpendOpen] = useState<boolean>(false);
    const [spendGoal, setSpendGoal] = useState<SavingsGoal | null>(null);
    const [editingSpend, setEditingSpend] = useState<Expense | null>(null);
    const [deletingSpend, setDeletingSpend] = useState<Expense | null>(null);

    // Map expenses linked to each goal
    const goalExpensesMap = useMemo(() => {
        const map = new Map<string, Expense[]>();
        for (const exp of expenses) {
            if (!exp.goal_id) continue;
            const list = map.get(exp.goal_id) || [];
            list.push(exp);
            map.set(exp.goal_id, list);
        }
        return map;
    }, [expenses]);

    const doneGoalSpend = useMemo(() => {
        if (!doneGoal) return 0;
        const linked = goalExpensesMap.get(doneGoal.id) || [];
        const sum = linked.reduce((acc, exp) => acc + exp.amount, 0);
        return Math.round(sum * 100) / 100;
    }, [doneGoal, goalExpensesMap]);

    const canMatchDoneGoalSpend = Boolean(
        doneGoal &&
        doneGoalSpend > 0 &&
        doneGoalSpend <
            Math.round(Math.max(0, doneGoal.target_amount) * 100) / 100,
    );

    // Perspective-filtered goals if applicable, sorted by target_date (earliest first)
    const perspectiveGoals = useMemo(() => {
        return sortGoalsByDate(
            goals.filter((g) => {
                if (perspective === "household") return true;
                // Household goals and the member's own individual goals
                return goalVisibleToMember(g, activeMember?.id);
            }),
        );
    }, [goals, perspective, activeMember]);

    const goalMembers = useMemo(
        () => overview?.members ?? ctxMembers,
        [overview, ctxMembers],
    );
    const goalMemberIds = useMemo(
        () => goalMembers.map((m) => m.id),
        [goalMembers],
    );

    // Member view: each household goal's share for the active member.
    const shareMemberId =
        perspective !== "household" ? (activeMember?.id ?? null) : null;
    const memberShareByGoalId = useMemo(() => {
        const map = new Map<
            string,
            { pct: number; householdTarget: number; spent: number }
        >();
        if (!shareMemberId) return map;
        for (const goal of goals) {
            if (goal.owner_id) continue;
            const s = memberGoalShare(
                goal,
                shareMemberId,
                goalMemberIds,
                goalExpensesMap.get(goal.id) || [],
            );
            map.set(goal.id, {
                pct: s.pct,
                spent: s.spent,
                householdTarget: goal.target_amount,
            });
        }
        return map;
    }, [shareMemberId, goals, goalMemberIds, goalExpensesMap]);

    // Filtered by Active Tab
    const inProgressGoals = useMemo(() => {
        return perspectiveGoals.filter((g) => g.status !== "achieved");
    }, [perspectiveGoals]);

    const achievedGoals = useMemo(() => {
        return perspectiveGoals.filter((g) => g.status === "achieved");
    }, [perspectiveGoals]);

    const displayedGoals = useMemo(() => {
        if (activeTab === "in_progress") return inProgressGoals;
        if (activeTab === "achieved") return achievedGoals;
        return perspectiveGoals;
    }, [perspectiveGoals, activeTab, inProgressGoals, achievedGoals]);

    // Looked up live, so a save updates the open sheet
    const sheetGoal = goals.find((g) => g.id === sheetGoalId) ?? null;

    const openGoalSheet = useCallback((goalId: string) => {
        setActionError(null);
        setSheetGoalId(goalId);
        setIsSheetOpen(true);
    }, []);

    const ownerOf = (goal: SavingsGoal) =>
        perspective === "household" && goal.owner_id
            ? (goalMembers.find((m) => m.id === goal.owner_id) ?? null)
            : null;

    // Handle deep-link scrolling and highlighting from notifications (?goalId=...)
    useEffect(() => {
        if (!targetGoalId || goalsLoading || !goalsData) return;
        if (processedGoalIdRef.current === targetGoalId) return;

        const targetGoal = goals.find((g) => g.id === targetGoalId);
        if (!targetGoal) {
            processedGoalIdRef.current = targetGoalId;
            const newParams = new URLSearchParams(searchParams);
            newParams.delete("goalId");
            setSearchParams(newParams, { replace: true });
            return;
        }

        processedGoalIdRef.current = targetGoalId;

        // 1. Perspective check: if target goal is hidden by member perspective, switch to household
        if (
            perspective !== "household" &&
            !goalVisibleToMember(targetGoal, activeMember?.id)
        ) {
            setPerspective("household");
        }

        // 2. Filter check: if target goal is hidden by active filter tab, switch to 'all'
        const isGoalAchieved = targetGoal.status === "achieved";
        if (
            (activeTab === "in_progress" && isGoalAchieved) ||
            (activeTab === "achieved" && !isGoalAchieved)
        ) {
            setActiveTab("all");
        }

        // 3. Highlight the goal's row and open its sheet
        setHighlightedGoalId(targetGoalId);
        openGoalSheet(targetGoalId);

        // 4. Clean up query param from URL so page refreshes don't re-trigger it
        const newParams = new URLSearchParams(searchParams);
        newParams.delete("goalId");
        setSearchParams(newParams, { replace: true });

        // 5. Scroll into view after DOM paint
        if (scrollTimerRef.current) {
            clearTimeout(scrollTimerRef.current);
        }
        scrollTimerRef.current = setTimeout(() => {
            const el = document.getElementById(`goal-card-${targetGoalId}`);
            if (el) {
                const reduced =
                    typeof window !== "undefined" &&
                    typeof window.matchMedia === "function" &&
                    window.matchMedia("(prefers-reduced-motion: reduce)")
                        .matches;
                el.scrollIntoView({
                    behavior: reduced ? "auto" : "smooth",
                    block: "center",
                });
            }
            scrollTimerRef.current = null;
        }, 100);

        // 6. Gracefully fade out highlight after 3 seconds
        if (highlightTimerRef.current) {
            clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = setTimeout(() => {
            setHighlightedGoalId((curr) =>
                curr === targetGoalId ? null : curr,
            );
            highlightTimerRef.current = null;
        }, 3000);
    }, [
        targetGoalId,
        goals,
        goalsLoading,
        goalsData,
        perspective,
        activeMember,
        activeTab,
        searchParams,
        setSearchParams,
        setPerspective,
        openGoalSheet,
    ]);

    // Reset processed ref when query param is cleared, allowing re-navigation later
    useEffect(() => {
        if (!targetGoalId) {
            processedGoalIdRef.current = null;
        }
    }, [targetGoalId]);

    // Cleanup timers on unmount. StrictMode remounts once in dev, so forget the
    // processed goal too, or its scroll never runs.
    useEffect(() => {
        return () => {
            processedGoalIdRef.current = null;
            if (scrollTimerRef.current) {
                clearTimeout(scrollTimerRef.current);
            }
            if (highlightTimerRef.current) {
                clearTimeout(highlightTimerRef.current);
            }
        };
    }, []);

    // Handlers
    const handleOpenCreateModal = () => {
        setEditingGoal(null);
        setIsAddEditOpen(true);
    };

    const handleOpenEditModal = (goal: SavingsGoal) => {
        setEditingGoal(goal);
        setIsAddEditOpen(true);
    };

    const handleOpenMarkDone = (goal: SavingsGoal) => {
        setMatchSpendOnDone(false);
        setDoneGoal(goal);
    };

    const handleConfirmDone = async () => {
        if (!doneGoal) return;
        const updates: Partial<SavingsGoal> = { status: "achieved" };
        if (canMatchDoneGoalSpend && matchSpendOnDone) {
            updates.target_amount = doneGoalSpend;
        }
        await updateGoalMutation.mutateAsync({
            id: doneGoal.id,
            updates,
        });
        feedback.milestone("goal-complete", {
            dedupeKey: `goal-complete:${doneGoal.id}`,
            title: "Goal reached! 🎉",
            subtitle: doneGoal.title,
        });
        setDoneGoal(null);
        setMatchSpendOnDone(false);
    };

    const handleMatchTargetToSpend = async (
        goal: SavingsGoal,
        actualSpend: number,
    ) => {
        await updateGoalMutation.mutateAsync({
            id: goal.id,
            updates: { target_amount: actualSpend },
        });
        feedback.routine("edit");
    };

    const handleReopen = async (goal: SavingsGoal) => {
        try {
            setActionError(null);
            await updateGoalMutation.mutateAsync({
                id: goal.id,
                updates: { status: "on_track" },
            });
        } catch (err: unknown) {
            console.error("Failed to reopen goal:", err);
            setActionError(
                err instanceof Error && err.message
                    ? err.message
                    : "Failed to reopen goal. Please try again.",
            );
        }
    };

    const handleApplyDelay = async (goalId: string, months: number) => {
        const goal = goals.find((g) => g.id === goalId);
        if (!goal) return;
        await updateGoalMutation.mutateAsync({
            id: goalId,
            updates: { target_date: addMonths(goal.target_date, months) },
        });
    };

    const handleApplyLowerTarget = async (
        goalId: string,
        targetAmount: number,
    ) => {
        await updateGoalMutation.mutateAsync({
            id: goalId,
            updates: { target_amount: targetAmount },
        });
    };

    const handleApplyTrim = async (
        categoryId: string,
        monthlyAmount: number,
    ) => {
        const baseProfiles = await financeService.getBaseProfiles();
        await applyTrimTradeOff({
            categoryId,
            monthlyAmount,
            categories,
            baseProfiles,
            recurringItems: recurringData ?? [],
            getBaseAllocations: (profileId) =>
                financeService.getBaseAllocations(profileId),
            getMonthlyBudget: (month, memberId) =>
                financeService.getMonthlyBudget(month, memberId),
            updateBaseProfile: (profile, allocations) =>
                financeService.updateBaseProfile(profile, allocations),
        });
        invalidateBudget();
    };

    const handleOpenSpendModal = (goal: SavingsGoal) => {
        setSpendGoal(goal);
        setIsSpendOpen(true);
    };

    const handleGoalSaved = async () => {
        // Invalidation is handled by the goal mutation hooks
    };

    const handleSpendSaved = async () => {
        invalidateGoals();
        invalidateExpenses();
    };

    const handleSpendUpdated = (updated: Expense) => {
        const fromGoalId = editingSpend?.goal_id ?? null;
        const toGoalId = updated.goal_id ?? null;
        if (fromGoalId && toGoalId !== fromGoalId) {
            const toGoal = toGoalId
                ? goals.find((g) => g.id === toGoalId)
                : undefined;
            emitAppEvent("app:notice", {
                title: toGoal ? `Moved to ${toGoal.title}` : "Moved to budget",
                subtitle: updated.item,
            });
        }
        setEditingSpend(null);
        invalidateGoals();
        invalidateExpenses();
    };

    const handleSpendDeleted = () => {
        setDeletingSpend(null);
        setEditingSpend(null);
        invalidateGoals();
        invalidateExpenses();
    };

    const showsContent = !goalsIsError || Boolean(goalsData);
    // The figure leads; without it the button stays at the top
    const hasHero = showsContent && !isLoading && funded.status === "ready";
    const addButton = (
        <div className="flex items-center justify-end">
            <Button
                variant="primary"
                className="min-h-11"
                aria-label="+ New Goal"
                leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />}
                onClick={handleOpenCreateModal}
            >
                New Goal
            </Button>
        </div>
    );

    return (
        <div
            className={`space-y-5 ${!embedded ? "pb-20 md:pb-12" : ""} ${className}`.trim()}
        >
            {/* Page Header (Compact if embedded) */}
            {!embedded ? (
                <PageHeader
                    title="Goals"
                    actions={
                        <Button
                            variant="primary"
                            aria-label="+ New Goal"
                            className="w-full sm:w-auto"
                            leftIcon={
                                <Plus className="h-4 w-4" strokeWidth={2.5} />
                            }
                            onClick={handleOpenCreateModal}
                        >
                            New Goal
                        </Button>
                    }
                />
            ) : (
                !hasHero && addButton
            )}

            {/* Error Alert */}
            {goalsIsError && (
                <QueryErrorAlert
                    error={goalsError}
                    onRetry={() => void refetchGoals()}
                />
            )}
            {actionError && !isSheetOpen && (
                <Alert
                    variant="danger"
                    title="Couldn't reopen goal"
                    onClose={() => setActionError(null)}
                >
                    {actionError}
                </Alert>
            )}

            {showsContent &&
                (isLoading ? (
                    <GoalsSkeleton />
                ) : (
                    <>
                        <GoalsHero funded={funded} />
                        {embedded && hasHero && addButton}

                        <RoadmapSummary
                            roadmap={roadmap}
                            onAddGoal={handleOpenCreateModal}
                            onApplyDelay={handleApplyDelay}
                            onApplyLowerTarget={handleApplyLowerTarget}
                            onApplyTrim={handleApplyTrim}
                        />

                        {/* Filter Tabs */}
                        <SegmentedTabs
                            tabs={[
                                {
                                    id: "in_progress",
                                    label: "Active",
                                    badge: tabCount(inProgressGoals.length),
                                },
                                {
                                    id: "achieved",
                                    label: "Done",
                                    badge: tabCount(achievedGoals.length),
                                },
                                {
                                    id: "all",
                                    label: "All",
                                    badge: tabCount(perspectiveGoals.length),
                                },
                            ]}
                            activeTab={activeTab}
                            onChange={(tabId) =>
                                setActiveTab(tabId as GoalFilterTab)
                            }
                            accent="lilac"
                            size="sm"
                            ariaLabel="Goals status filter"
                        />

                        {displayedGoals.length === 0 ? (
                            <EmptyStateCard
                                illustration={
                                    <StickerIcon
                                        icon={Target}
                                        className="h-14 w-14"
                                    />
                                }
                                title="No Goals"
                                description={
                                    perspectiveGoals.length === 0
                                        ? "Add a goal to start tracking savings progress."
                                        : "No goals found in this view."
                                }
                                action={
                                    <Button
                                        variant="primary"
                                        onClick={handleOpenCreateModal}
                                        leftIcon={
                                            <Plus className="h-4 w-4 stroke-3" />
                                        }
                                    >
                                        Add Goal
                                    </Button>
                                }
                            />
                        ) : (
                            <Card
                                padding="none"
                                className="px-3.5"
                                id="goals-tabpanel"
                                role="tabpanel"
                            >
                                <div className="divide-y divide-(--border-subtle)">
                                    <AnimatePresence initial={false}>
                                        {displayedGoals.map((goal) => (
                                            <m.div key={goal.id} {...listItem}>
                                                <GoalCard
                                                    goal={goal}
                                                    linkedExpenses={goalExpensesMap.get(
                                                        goal.id,
                                                    )}
                                                    plan={roadmap.byGoalId.get(
                                                        goal.id,
                                                    )}
                                                    members={goalMembers}
                                                    owner={ownerOf(goal)}
                                                    share={memberShareByGoalId.get(
                                                        goal.id,
                                                    )}
                                                    onOpen={(g) =>
                                                        openGoalSheet(g.id)
                                                    }
                                                    isHighlighted={
                                                        highlightedGoalId ===
                                                        goal.id
                                                    }
                                                />
                                            </m.div>
                                        ))}
                                    </AnimatePresence>
                                </div>
                            </Card>
                        )}
                    </>
                ))}

            {sheetGoal && (
                <GoalSheet
                    key={sheetGoal.id}
                    isOpen={isSheetOpen}
                    onClose={() => setIsSheetOpen(false)}
                    goal={sheetGoal}
                    linkedExpenses={goalExpensesMap.get(sheetGoal.id)}
                    plan={roadmap.byGoalId.get(sheetGoal.id)}
                    members={goalMembers}
                    owner={ownerOf(sheetGoal)}
                    share={memberShareByGoalId.get(sheetGoal.id)}
                    onEdit={handleOpenEditModal}
                    onMarkDone={handleOpenMarkDone}
                    onReopen={handleReopen}
                    onMatchTargetToSpend={handleMatchTargetToSpend}
                    onSpendFromGoal={handleOpenSpendModal}
                    onEditSpend={setEditingSpend}
                    error={actionError}
                    onDismissError={() => setActionError(null)}
                />
            )}

            {/* Add / Edit Goal Modal */}
            <AddEditGoalModal
                isOpen={isAddEditOpen}
                onClose={() => setIsAddEditOpen(false)}
                goal={editingGoal}
                onGoalSaved={handleGoalSaved}
                householdId={overview?.household.id}
                averageMonthlySpend={roadmap.baseline.averageMonthlySpend}
                members={goalMembers}
                defaultOwnerId={
                    perspective !== "household"
                        ? (activeMember?.id ?? null)
                        : null
                }
                hasBufferGoal={goals.some(
                    (g) => g.goal_type === "buffer" && g.id !== editingGoal?.id,
                )}
            />

            {/* Mark Done confirmation */}
            <ConfirmModal
                isOpen={Boolean(doneGoal)}
                onClose={() => {
                    setDoneGoal(null);
                    setMatchSpendOnDone(false);
                }}
                onConfirm={handleConfirmDone}
                title="Mark Done?"
                variant="primary"
                confirmLabel="Mark Done"
            >
                {doneGoal && (
                    <div className="space-y-3">
                        <p className="text-sm text-(--text-ink)">
                            {doneGoal.emoji} {doneGoal.title} leaves the plan.
                        </p>
                        {canMatchDoneGoalSpend && (
                            <label className="flex items-start gap-2.5 rounded-xl border border-(--border-subtle) bg-(--bg-canvas) p-3 min-h-11 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={matchSpendOnDone}
                                    onChange={(e) =>
                                        setMatchSpendOnDone(e.target.checked)
                                    }
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-(--peony) cursor-pointer"
                                />
                                <span className="min-w-0 flex-1 text-xs font-semibold text-(--text-ink)">
                                    Match target to actual spend (
                                    <CurrencyText amount={doneGoalSpend} />)
                                </span>
                            </label>
                        )}
                    </div>
                )}
            </ConfirmModal>

            {/* Spend from Goal: the Add Expense form with this goal picked */}
            <ExpenseFormModal
                isOpen={isSpendOpen}
                onClose={() => {
                    setIsSpendOpen(false);
                    setSpendGoal(null);
                }}
                initialGoalId={spendGoal?.id}
                categories={categories}
                members={goalMembers}
                goals={goals}
                defaultPayerId={activeMember?.id}
                onExpenseAdded={handleSpendSaved}
            />

            {/* Edit a goal spend: full edit, incl. moving it off the goal */}
            {editingSpend && (
                <ExpenseFormModal
                    isOpen={Boolean(editingSpend)}
                    onClose={() => setEditingSpend(null)}
                    expense={editingSpend}
                    onDelete={setDeletingSpend}
                    categories={categories}
                    members={overview?.members || ctxMembers}
                    goals={goals}
                    onExpenseUpdated={handleSpendUpdated}
                />
            )}

            {/* Delete a goal spend */}
            {deletingSpend && (
                <DeleteExpenseModal
                    isOpen={Boolean(deletingSpend)}
                    onClose={() => setDeletingSpend(null)}
                    expense={deletingSpend}
                    categories={categories}
                    members={overview?.members || ctxMembers}
                    onDeleted={handleSpendDeleted}
                />
            )}
        </div>
    );
}
