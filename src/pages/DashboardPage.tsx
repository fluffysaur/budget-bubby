/**
 * DashboardPage Component
 * Home screen focused on the daily question "how much can I still spend?":
 * - Greeting card: your Bubby, a greeting and the quest bars
 * - Alerts carousel (category caps, card bills, Inbox, weekly recap)
 * - Left to Spend hero with per-category meters
 * - Set aside tiles from payday until they are done
 * - Recent expenses and upcoming bills
 *
 * Net worth lives on Accounts, goals on Plan, settlement on Spend > Expenses,
 * and the live Bubby in the header.
 */

import { RoadmapChip } from "../components/roadmap/RoadmapChip";
import { useCallback, useMemo, useState } from "react";
import { useHousehold } from "../context/HouseholdContext";
import { DashboardSkeleton, QueryErrorAlert } from "../components/ui";
import {
    useRecurringItemsQuery,
    useBudgetDetailQuery,
} from "../hooks/finance/budget";
import {
    useCreditCardStatementsQuery,
    useCreditCardsQuery,
} from "../hooks/finance/cards";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { useInboxSummary } from "../hooks/finance/inbox";
import { usePiggyBanksQuery } from "../hooks/finance/piggy";
import { useLoggedInMember } from "../hooks/useLoggedInMember";
import { useNotificationPrefsRead } from "../hooks/useNotificationPrefsRead";
import { useCurrentMonth } from "../hooks/useCurrentMonth";
import { useLazyMockDefaults } from "../hooks/useLazyMockDefaults";
import {
    computeSpendableCategoryViews,
    filterStatementsForPerspective,
    isSpendableCategory,
} from "../lib/financialFormulas";
import { filterPiggiesForPerspective } from "../lib/piggyBank";
import { isRecurringItemOwnedBy } from "../lib/recurringItems";
import { UpcomingBillsWidget } from "../components/dashboard/UpcomingBillsWidget";
import { CategoryLimitToastHost } from "../components/budget/CategoryLimitToast";
import { HomeAlertsCarousel } from "../components/dashboard/HomeAlertsCarousel";
import { HomeGreetingCard } from "../components/dashboard/HomeGreetingCard";
import { RecentTransactionsCard } from "../components/dashboard/RecentTransactionsCard";
import { LeftToSpendHero } from "../components/dashboard/LeftToSpendHero";
import { SetAsideHomeCard } from "../components/dashboard/SetAsideHomeCard";
import { PiggyHomeCard } from "../components/piggy/PiggyHomeCard";
import { recapWeekFor } from "../lib/bubby/recap";
import { readBubbyStore } from "../lib/bubby/storage";
import type {
    CreditCard,
    CreditCardStatement,
    PiggyBank,
    PiggyCoin,
} from "../types/finance";
import { daysInMonthOf, toSgtDateString } from "../lib/bubby/dates";

const NO_CARDS: CreditCard[] = [];
const NO_STATEMENTS: CreditCardStatement[] = [];
const NO_PIGGIES: PiggyBank[] = [];
const NO_PIGGY_COINS: PiggyCoin[] = [];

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
    const memberIds = useMemo(() => members.map((m) => m.id), [members]);

    // TanStack Query Cached Data Hooks
    const { data: recurringItemsData } = useRecurringItemsQuery();
    const statementsQuery = useCreditCardStatementsQuery();
    const cardsQuery = useCreditCardsQuery();
    const statementsData = statementsQuery.data;
    const cardsData = cardsQuery.data;
    const { me } = useLoggedInMember();
    const { prefs: notificationPrefs, isReady: prefsReady } =
        useNotificationPrefsRead(me?.id ?? "");
    const { data: inboxSummary, isPending: inboxPending } = useInboxSummary();
    const { data: piggyData } = usePiggyBanksQuery();
    const { invalidateCreditCards } = useInvalidateFinance();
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
    const visiblePiggies = useMemo(
        () =>
            filterPiggiesForPerspective(
                piggyData?.piggies ?? NO_PIGGIES,
                perspective,
                activeMember?.id,
            ),
        [piggyData?.piggies, perspective, activeMember?.id],
    );
    const creditCardStatements = useMemo(
        () =>
            filterStatementsForPerspective(
                statementsData ?? [],
                perspective,
                activeMember?.id,
            ),
        [statementsData, perspective, activeMember?.id],
    );
    const creditCards = useMemo(() => cardsData ?? [], [cardsData]);
    const cardMemberId =
        perspective === "household" ? undefined : activeMember?.id;
    const monthlyBudget = budgetData || null;

    // Bills need both card queries; a failed one drops bills rather than
    // blocking the other alerts
    const billsReady = cardsQuery.isSuccess && statementsQuery.isSuccess;
    const cardsSettled =
        (cardsQuery.isSuccess || cardsQuery.isError) &&
        (statementsQuery.isSuccess || statementsQuery.isError);
    const alertsReady =
        Boolean(budgetData) &&
        !budgetPlaceholder &&
        cardsSettled &&
        !inboxPending &&
        prefsReady;
    const inboxCount =
        inboxSummary?.available && inboxSummary.pendingCount > 0
            ? inboxSummary.pendingCount
            : 0;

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
                color: bc.category?.color || "#10b981",
                spent: Math.round(spent * 100) / 100,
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

    // Weekly recap: decided once per visit (Mon-Wed, until acknowledged)
    const [recapWeek] = useState(() =>
        recapWeekFor(toSgtDateString(), readBubbyStore().recapSeenWeek),
    );
    const weeklyBudget =
        perspective === "household" && spendableSummary.totalAllocated > 0
            ? (spendableSummary.totalAllocated * 7) /
              daysInMonthOf(toSgtDateString())
            : null;

    const handleOpenInbox = useCallback(
        () => onNavigateTab?.("inbox"),
        [onNavigateTab],
    );
    const handleOpenPath = useCallback(
        (path: string) => onNavigateTab?.(path),
        [onNavigateTab],
    );
    const handleNavigateBudget = useCallback(
        () => onNavigateTab?.("budget"),
        [onNavigateTab],
    );
    const handleNavigateExpenses = useCallback(
        () => onNavigateTab?.("expenses"),
        [onNavigateTab],
    );
    const handleNavigateGoals = useCallback(
        () => onNavigateTab?.("goals"),
        [onNavigateTab],
    );
    const handleNavigateRecurring = useCallback(
        () => onNavigateTab?.("recurring"),
        [onNavigateTab],
    );
    const handleNavigatePiggy = useCallback(
        () => onNavigateTab?.("piggy"),
        [onNavigateTab],
    );

    const categoriesList = useMemo(
        () => monthlyBudget?.categories || [],
        [monthlyBudget?.categories],
    );

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            <HomeGreetingCard />
            {/* Alerts: caps, card bills, Inbox, recap (full-bleed scroller) */}
            {!isLoading && (!budgetError || Boolean(budgetData)) && (
                <div
                    className={
                        budgetPlaceholder
                            ? "opacity-60 transition-opacity"
                            : "transition-opacity"
                    }
                >
                    <HomeAlertsCarousel
                        categories={categoriesList}
                        cards={billsReady ? creditCards : NO_CARDS}
                        statements={
                            billsReady ? creditCardStatements : NO_STATEMENTS
                        }
                        memberId={cardMemberId}
                        month={currentMonth}
                        perspectiveKey={perspective}
                        ready={alertsReady}
                        warningPct={notificationPrefs.budget_warning_pct}
                        inboxPending={inboxCount}
                        recapWeek={recapWeek}
                        weeklyBudget={weeklyBudget}
                        onNavigateCategory={handleNavigateBudget}
                        onOpenInbox={handleOpenInbox}
                        onOpenPiggy={handleNavigatePiggy}
                        onSeeSpend={handleNavigateExpenses}
                        onPaid={invalidateCreditCards}
                        piggies={visiblePiggies}
                        piggyCoins={piggyData?.coins ?? NO_PIGGY_COINS}
                        currentMemberId={me?.id ?? null}
                    />
                </div>
            )}
            <div className="mx-auto w-full max-w-5xl space-y-5">
                {/* Single mount per page: toast + sound on expenseAdded, even when no alert slide exists */}
                <CategoryLimitToastHost categories={categoriesList} />

                {budgetError && (
                    <QueryErrorAlert
                        error={budgetErrorObj}
                        onRetry={() => void refetchBudget()}
                    />
                )}

                {isLoading ? (
                    <DashboardSkeleton />
                ) : (
                    (!budgetError || Boolean(budgetData)) && (
                        <div
                            className={
                                budgetPlaceholder
                                    ? "space-y-5 opacity-60 transition-opacity"
                                    : "space-y-5 transition-opacity"
                            }
                        >
                            {/* One child, so the gap collapses with the card */}
                            <div>
                                {/* Left to Spend hero */}
                                <LeftToSpendHero
                                    summary={spendableSummary}
                                    onNavigateBudget={
                                        onNavigateTab
                                            ? handleNavigateBudget
                                            : undefined
                                    }
                                />

                                {/* Payday checklist */}
                                <SetAsideHomeCard
                                    budget={monthlyBudget}
                                    members={members}
                                    memberIds={memberIds}
                                    byPerson={
                                        perspective === "household" &&
                                        members.length > 1
                                    }
                                    onOpenPath={handleOpenPath}
                                />
                            </div>

                            {/* Latest expenses this month */}
                            <RecentTransactionsCard
                                onSeeAll={
                                    onNavigateTab
                                        ? handleNavigateExpenses
                                        : undefined
                                }
                            />

                            {/* Piggy Bank one-tap savings jar */}
                            <PiggyHomeCard
                                onOpenPiggy={
                                    onNavigateTab
                                        ? handleNavigatePiggy
                                        : undefined
                                }
                            />

                            {/* Household plan verdict */}
                            <RoadmapChip
                                onOpen={
                                    onNavigateTab
                                        ? handleNavigateGoals
                                        : undefined
                                }
                            />

                            {/* Upcoming bills */}
                            <UpcomingBillsWidget
                                recurringItems={recurringItems}
                                onViewAll={handleNavigateRecurring}
                            />
                        </div>
                    )
                )}
            </div>
        </div>
    );
}

export default DashboardPage;
