/**
 * DashboardPage Component
 * Home screen focused on the daily question "how much can I still spend?":
 * - Greeting band: Left to Spend beside your Bubby, a pace meter and your most
 *   urgent notification (the rest are behind the bell)
 * - A tile per category (tap one for its detail)
 * - Set aside tiles from payday, recent expenses, bills
 *
 * Net worth lives on Accounts, goals and piggies on Plan, settlement on
 * Spend > Expenses, and the live Bubby in the header.
 */

import { useCallback, useMemo, useState } from "react";
import { useHousehold } from "../context/HouseholdContext";
import { DashboardSkeleton, QueryErrorAlert } from "../components/ui";
import {
    useRecurringItemsQuery,
    useBudgetDetailQuery,
} from "../hooks/finance/budget";
import { useCurrentMonth, useToday } from "../hooks/useCurrentMonth";
import { useLazyMockDefaults } from "../hooks/useLazyMockDefaults";
import {
    computeSpendableCategoryViews,
    isSpendableCategory,
} from "../lib/financialFormulas";
import { isRecurringItemOwnedBy } from "../lib/recurringItems";
import { UpcomingBillsWidget } from "../components/dashboard/UpcomingBillsWidget";
import { CategoryLimitToastHost } from "../components/budget/CategoryLimitToast";
import {
    CategoryTiles,
    CategoryTilesSkeleton,
} from "../components/dashboard/CategoryTiles";
import { HomeGreetingCard } from "../components/dashboard/HomeGreetingCard";
import { RecentTransactionsCard } from "../components/dashboard/RecentTransactionsCard";
import {
    LeftToSpendFigure,
    LeftToSpendFigureSkeleton,
    LeftToSpendPulse,
    LeftToSpendPulseSkeleton,
} from "../components/dashboard/LeftToSpendHero";
import { CategoryDetailSheet } from "../components/dashboard/CategoryDetailSheet";
import { HomeNotification } from "../components/notifications/HomeNotification";
import { SetAsideHomeCard } from "../components/dashboard/SetAsideHomeCard";
import { getMonthPace } from "../lib/spendPace";
import { expensesPath } from "../lib/sectionPaths";
import { keys } from "../lib/queryKeys";
import { useSafeQueryClient } from "../hooks/finance/shared";

export interface DashboardPageProps {
    className?: string;
    onNavigateTab?: (tab: string) => void;
}

export function DashboardPage({
    className = "",
    onNavigateTab,
}: DashboardPageProps) {
    const {
        perspective,
        activeMember,
        members: ctxMembers,
        isMockMode,
    } = useHousehold();

    const { members: mockMembers } = useLazyMockDefaults(
        isMockMode && !(ctxMembers && ctxMembers.length > 0),
    );
    const members = useMemo(
        () =>
            ctxMembers && ctxMembers.length > 0
                ? ctxMembers
                : isMockMode
                  ? mockMembers
                  : [],
        [ctxMembers, isMockMode, mockMembers],
    );

    const currentMonth = useCurrentMonth();
    const pace = getMonthPace(currentMonth, useToday());
    const memberIds = useMemo(() => members.map((m) => m.id), [members]);

    // TanStack Query Cached Data Hooks
    const { data: recurringItemsData } = useRecurringItemsQuery();
    // Combined view shows the household total, same as Budget
    const {
        data: budgetData,
        isPending: budgetPending,
        isPlaceholderData: budgetPlaceholder,
        isError: budgetError,
        error: budgetErrorObj,
        refetch: refetchBudget,
    } = useBudgetDetailQuery(
        currentMonth,
        perspective,
        activeMember?.id,
        memberIds,
    );

    const recurringItems = useMemo(() => {
        const all = recurringItemsData || [];
        if (perspective === "household") return all;
        if (!activeMember) return [];
        return all.filter((item) =>
            isRecurringItemOwnedBy(item, activeMember.id),
        );
    }, [recurringItemsData, perspective, activeMember]);
    const queryClient = useSafeQueryClient();
    const monthlyBudget = budgetData || null;

    const isMembersPending = !isMockMode && members.length === 0;
    const isLoading = isMembersPending || (budgetPending && !budgetData);

    // Spendable budget: total left plus a meter per spendable category
    const spendableSummary = useMemo(() => {
        const budgetCategories = monthlyBudget?.categories || [];
        const spendable = budgetCategories.filter((bc) =>
            bc.category ? isSpendableCategory(bc.category) : false,
        );
        // Same Buffer-absorption figures as the Budget page
        const { views } = computeSpendableCategoryViews(budgetCategories);

        const spendableItems = spendable.map((bc) => {
            const allocated = bc.allocated_amount || 0;
            const spent = bc.actualSpent || 0;
            const view = views[bc.category_id];
            const status = view?.status ?? "normal";
            const baseRemaining =
                view?.remaining ??
                (bc.remaining !== undefined ? bc.remaining : allocated - spent);
            // Partly covered: show only what Buffer could not absorb
            const remaining =
                status === "partially_covered"
                    ? -(view?.uncovered ?? 0)
                    : baseRemaining;
            const meterValue = view?.meterValue ?? spent;
            const pct =
                allocated > 0
                    ? Math.min(100, Math.round((meterValue / allocated) * 100))
                    : 0;
            const ownerName = bc.category?.member_id
                ? (members.find((m) => m.id === bc.category?.member_id)
                      ?.display_name ?? "Personal")
                : undefined;
            return {
                id: bc.category_id,
                name: bc.category?.name || "Category",
                color: bc.category?.color || "var(--tone-ok)",
                icon: bc.category?.icon,
                spent: Math.round(spent * 100) / 100,
                used: Math.round(meterValue * 100) / 100,
                allocated: Math.round(allocated * 100) / 100,
                remaining: Math.round(remaining * 100) / 100,
                pct,
                status,
                ownerName,
            };
        });

        const totalAllocated =
            monthlyBudget?.spendableAllocated ??
            spendableItems.reduce((s, c) => s + c.allocated, 0);
        const totalSpent =
            monthlyBudget?.spendableSpent ??
            spendableItems.reduce((s, c) => s + c.spent, 0);
        const totalRemaining =
            monthlyBudget?.spendableRemaining ?? totalAllocated - totalSpent;
        const totalPct =
            totalAllocated > 0
                ? Math.min(100, Math.round((totalSpent / totalAllocated) * 100))
                : 0;

        return {
            totalAllocated,
            totalSpent,
            totalRemaining,
            totalPct,
            categories: spendableItems,
        };
    }, [monthlyBudget, members]);

    const handleNavigateBudget = useCallback(
        () => onNavigateTab?.("budget"),
        [onNavigateTab],
    );
    const handleNavigateExpenses = useCallback(
        () => onNavigateTab?.("expenses"),
        [onNavigateTab],
    );
    const handleNavigateRecurring = useCallback(
        () => onNavigateTab?.("recurring"),
        [onNavigateTab],
    );
    // Tapped category. The id stays while its sheet closes, so it doesn't empty
    const [detail, setDetail] = useState({ id: "", isOpen: false });
    const openDetail = useCallback(
        (id: string) => setDetail({ id, isOpen: true }),
        [],
    );
    const closeDetail = useCallback(
        () => setDetail((prev) => ({ ...prev, isOpen: false })),
        [],
    );
    const detailCategory =
        spendableSummary.categories.find((c) => c.id === detail.id) ?? null;
    const handleSeeSpends = useCallback(
        (categoryId: string) =>
            onNavigateTab?.(expensesPath({ categoryId, month: currentMonth })),
        [onNavigateTab, currentMonth],
    );

    const categoriesList = useMemo(
        () => monthlyBudget?.categories || [],
        [monthlyBudget?.categories],
    );

    const retryBudget = () => {
        void refetchBudget().then(() =>
            queryClient.invalidateQueries({
                queryKey: keys.notifications.remindersAll,
            }),
        );
    };
    const hasBudget = !budgetError || Boolean(budgetData);
    const dimClass = `transition-opacity ${budgetPlaceholder ? "opacity-60" : ""}`;

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            <HomeGreetingCard
                figure={
                    isLoading ? (
                        <LeftToSpendFigureSkeleton />
                    ) : hasBudget ? (
                        <div className={dimClass}>
                            <LeftToSpendFigure summary={spendableSummary} />
                        </div>
                    ) : null
                }
                notification={
                    // Reminders need the budget too, so its error below covers both
                    <HomeNotification
                        onOpenPath={onNavigateTab}
                        hideError={!hasBudget}
                    />
                }
            >
                {isLoading ? (
                    <LeftToSpendPulseSkeleton />
                ) : hasBudget ? (
                    <div className={dimClass}>
                        <LeftToSpendPulse
                            summary={spendableSummary}
                            elapsed={pace?.elapsed}
                        />
                    </div>
                ) : null}
            </HomeGreetingCard>
            <div className="mx-auto w-full max-w-5xl space-y-5">
                {/* Single mount per page: toast + sound on expenseAdded, even with no notification for it */}
                <CategoryLimitToastHost categories={categoriesList} />

                {budgetError && (
                    <QueryErrorAlert
                        error={budgetErrorObj}
                        onRetry={retryBudget}
                    />
                )}

                {isLoading ? (
                    <>
                        <CategoryTilesSkeleton />
                        <DashboardSkeleton />
                    </>
                ) : (
                    hasBudget && (
                        <div className={`space-y-5 ${dimClass}`}>
                            <CategoryTiles
                                categories={spendableSummary.categories}
                                onSelectCategory={openDetail}
                                onNavigateBudget={
                                    onNavigateTab
                                        ? handleNavigateBudget
                                        : undefined
                                }
                            />

                            {/* One child, so the gap collapses with its card */}
                            <div>
                                {/* Payday checklist */}
                                <SetAsideHomeCard
                                    budget={monthlyBudget}
                                    members={members}
                                    memberIds={memberIds}
                                    byPerson={
                                        perspective === "household" &&
                                        members.length > 1
                                    }
                                />

                                {/* Latest expenses this month */}
                                <RecentTransactionsCard
                                    onSeeAll={
                                        onNavigateTab
                                            ? handleNavigateExpenses
                                            : undefined
                                    }
                                />
                            </div>

                            {/* Upcoming bills */}
                            <UpcomingBillsWidget
                                recurringItems={recurringItems}
                                onViewAll={handleNavigateRecurring}
                            />
                        </div>
                    )
                )}
            </div>

            <CategoryDetailSheet
                category={detailCategory}
                isOpen={detail.isOpen}
                onClose={closeDetail}
                month={currentMonth}
                onSeeSpends={handleSeeSpends}
                onOpenBudget={handleNavigateBudget}
            />
        </div>
    );
}

export default DashboardPage;
