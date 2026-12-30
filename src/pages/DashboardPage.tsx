/**
 * DashboardPage Component
 * Home screen focused on the daily question "how much can I still spend?":
 * - Greeting band: Left to Spend beside your Bubby, a pace meter and a card
 *   per category (tap one for its detail)
 * - Alerts carousel (category caps, card bills, piggy news, weekly recap)
 * - Captures to sort, set aside tiles from payday, recent expenses, bills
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
import {
    useCreditCardStatementsQuery,
    useCreditCardsQuery,
} from "../hooks/finance/cards";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { usePiggyBanksQuery } from "../hooks/finance/piggy";
import { useLoggedInMember } from "../hooks/useLoggedInMember";
import { useNotificationPrefsRead } from "../hooks/useNotificationPrefsRead";
import { useCurrentMonth, useToday } from "../hooks/useCurrentMonth";
import {
    readSweptMonth,
    useMonthEndSurplus,
    writeSweptMonth,
} from "../hooks/useMonthEndSurplus";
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
import {
    LeftToSpendFigure,
    LeftToSpendFigureSkeleton,
    LeftToSpendPulse,
    LeftToSpendPulseSkeleton,
} from "../components/dashboard/LeftToSpendHero";
import { CategoryDetailSheet } from "../components/dashboard/CategoryDetailSheet";
import { SortAlertCard } from "../components/inbox/SortAlertCard";
import { SetAsideHomeCard } from "../components/dashboard/SetAsideHomeCard";
import { recapWeekFor } from "../lib/bubby/recap";
import { getMonthPace } from "../lib/spendPace";
import { expensesPath } from "../lib/sectionPaths";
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
    const pace = getMonthPace(currentMonth, useToday());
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

    // Last month's leftover, until it is banked
    const surplusState = useMonthEndSurplus(currentMonth, {
        perspective,
        memberId: activeMember?.id,
    });
    const [sweptMonth, setSweptMonth] = useState(readSweptMonth);
    const surplus = useMemo(
        () =>
            surplusState.pending && sweptMonth !== surplusState.lastMonth
                ? {
                      month: surplusState.lastMonth,
                      amount: surplusState.surplusAmount,
                  }
                : null,
        [
            surplusState.pending,
            surplusState.lastMonth,
            surplusState.surplusAmount,
            sweptMonth,
        ],
    );
    const handleSurplusBanked = useCallback((month: string) => {
        writeSweptMonth(month);
        setSweptMonth(month);
    }, []);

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
        prefsReady &&
        surplusState.settled;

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
    const handleNavigateRecurring = useCallback(
        () => onNavigateTab?.("recurring"),
        [onNavigateTab],
    );
    const handleNavigatePiggy = useCallback(
        () => onNavigateTab?.("piggy"),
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
            >
                {isLoading ? (
                    <LeftToSpendPulseSkeleton />
                ) : hasBudget ? (
                    <div className={dimClass}>
                        <LeftToSpendPulse
                            summary={spendableSummary}
                            elapsed={pace?.elapsed}
                            onSelectCategory={openDetail}
                            onNavigateBudget={
                                onNavigateTab ? handleNavigateBudget : undefined
                            }
                        />
                    </div>
                ) : null}
            </HomeGreetingCard>
            {/* Alerts: caps, card bills, piggies, recap (full-bleed scroller) */}
            {!isLoading && hasBudget && (
                <div className={dimClass}>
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
                        recapWeek={recapWeek}
                        weeklyBudget={weeklyBudget}
                        onNavigateCategory={handleNavigateBudget}
                        onOpenPiggy={handleNavigatePiggy}
                        onSeeSpend={handleNavigateExpenses}
                        onPaid={invalidateCreditCards}
                        piggies={visiblePiggies}
                        piggyCoins={piggyData?.coins ?? NO_PIGGY_COINS}
                        currentMemberId={me?.id ?? null}
                        surplus={surplus}
                        onSurplusBanked={handleSurplusBanked}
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
                    hasBudget && (
                        <div className={`space-y-5 ${dimClass}`}>
                            {/* One child, so each gap collapses with its card */}
                            <div>
                                <SortAlertCard className="pb-5" />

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
