/**
 * Expenses Page
 * Minimal, Ledger-First Spend Hub:
 * - PageHeader with '+ Bulk Add' and 'Add Expense'
 * - Everyday spend this month, with goal-funded spend added below it
 * - Filter, Trends and Settle buttons, each opening its own sheet
 */

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQueries } from "@tanstack/react-query";
import {
    Plus,
    Scale,
    CheckCircle2,
    ListPlus,
    PiggyBank,
    TrendingUp,
    ChevronRight,
    ReceiptText,
    Repeat,
    Target,
} from "lucide-react";
import { ActionStripButton } from "../components/ui/ActionStrip";
import { MonthPicker } from "../components/budget/MonthPicker";
import { useHousehold } from "../context/HouseholdContext";
import {
    PageHeader,
    Button,
    ConfirmModal,
    Alert,
    DetailRows,
    DetailSheet,
    Skeleton,
    SkeletonGroup,
} from "../components/ui";
import {
    useRecurringItemsQuery,
    useBudgetHistoryQuery,
    useBaseProfilesQuery,
    useBaseAllocationsQuery,
    useBudgetDetailQuery,
} from "../hooks/finance/budget";
import { useCategoriesQuery } from "../hooks/finance/categories";
import {
    useExpensesQuery,
    matchesExpenseFilter,
    useAllExpensesQuery,
    useAddExpenseMutation,
    useDeleteExpenseMutation,
} from "../hooks/finance/expenses";
import { useGoalsQuery } from "../hooks/finance/goals";
import { useSettleUpsQuery } from "../hooks/finance/settleUps";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { useSubmitLock } from "../hooks/useSubmitLock";
import { financeService } from "../services/financeService";
import { formatSGDEstimate } from "../lib/currency";
import {
    getFilterMonthRange,
    getFilterTags,
    isExpenseVisibleForPerspective,
} from "../lib/expenseFilter";
import { aggregateSpendTags } from "../lib/spendTags";
import { addMonths, formatShortMonth, getCurrentMonth } from "../lib/dateUtils";
import { prefersReducedMotion } from "../lib/motion";
import type { ExpensesLink } from "../lib/sectionPaths";
import { useFollowCurrentMonth } from "../hooks/useCurrentMonth";
import { writeSweptMonth } from "../hooks/useMonthEndSurplus";
import { usePhoneLayout } from "../hooks/usePhoneLayout";
import {
    calculateHouseholdSettlement,
    calculateSharedExpenseSettlement,
    calculateExpenseTrendsSummary,
    calculateSpendablePacing,
    getMemberExpenseShare,
    getMemberSpendShare,
    summarizeGoalSpend,
} from "../lib/financialFormulas";
import { getSettlementMembers } from "../lib/members";
import {
    plannedPaymentCheck,
    withoutPlannedPayments,
} from "../lib/recurringLinks";
import { useLazyMockDefaults } from "../hooks/useLazyMockDefaults";
import { ExpenseFormModal } from "../components/expenses/ExpenseFormModal";
import { BulkAddExpenseModal } from "../components/expenses/BulkAddExpenseModal";
import { ExpenseListTable } from "../components/expenses/ExpenseListTable";
import { ExpenseTrendsCard } from "../components/expenses/ExpenseTrendsCard";
import { SettleUpHistory } from "../components/expenses/SettleUpHistory";
import { BankSurplusModal } from "../components/budget/BankSurplusModal";
import { keys } from "../lib/queryKeys";
import type { Expense, ExpenseFilter, SettleUp } from "../types/finance";
import { CurrencyText } from "../components/ui/CurrencyText";

export interface ExpensesPageProps {
    className?: string;
    embedded?: boolean;
    selectedMonth?: string;
    onChangeMonth?: (month: string) => void;
    isActive?: boolean;
    /** Spend's slot beside the tabs; when embedded, actions render there. */
    actionsSlot?: HTMLElement | null;
    /** Category and month to filter to; a new object applies again. */
    link?: ExpensesLink | null;
    /** Phones: the month pill, shown beside the month's summary. */
    monthControl?: ReactNode;
}

const EMPTY_SETTLE_UPS: SettleUp[] = [];

export function ExpensesPage({
    className = "",
    embedded = false,
    selectedMonth: controlledMonth,
    onChangeMonth,
    isActive = true,
    actionsSlot = null,
    link = null,
    monthControl = null,
}: ExpensesPageProps) {
    const isPhone = usePhoneLayout();
    const {
        perspective,
        overview,
        activeMember,
        members: ctxMembers,
        isMockMode,
    } = useHousehold();

    const { invalidateExpenses } = useInvalidateFinance();
    const addExpenseMutation = useAddExpenseMutation();
    const deleteExpenseMutation = useDeleteExpenseMutation();
    const { isPending: isSettling, runWithLock: runSettleLock } =
        useSubmitLock();

    const {
        members: mockMembers,
        categories: mockCategories,
        baseProfiles: mockBaseProfiles,
        baseAllocations: mockBaseAllocations,
    } = useLazyMockDefaults(isMockMode);

    const members = useMemo(
        () =>
            ctxMembers && ctxMembers.length > 0
                ? ctxMembers
                : isMockMode
                  ? mockMembers
                  : [],
        [ctxMembers, isMockMode, mockMembers],
    );

    // Shared month state (controlled by SpendPage when embedded, local fallback when standalone)
    const [uncontrolledMonth, setUncontrolledMonth] =
        useState<string>(getCurrentMonth);
    const activeSelectedMonth = controlledMonth ?? uncontrolledMonth;

    // Filter State
    const [filter, setFilter] = useState<ExpenseFilter>(() => ({
        startMonth: activeSelectedMonth,
        endMonth: activeSelectedMonth,
        search: "",
        categoryIds: undefined,
        payerId: undefined,
        isShared: undefined,
        tags: undefined,
    }));
    const autoClearedMonthForTagsRef = useRef(false);

    // Keep uncontrolled month on the live calendar month across rollover
    const currentMonth = useFollowCurrentMonth(
        controlledMonth === undefined ? uncontrolledMonth : undefined,
        setUncontrolledMonth,
    );

    // Sync filter month window whenever shared selectedMonth changes
    useEffect(() => {
        autoClearedMonthForTagsRef.current = false;
        setFilter((prev) => {
            if (
                prev.startMonth === activeSelectedMonth &&
                prev.endMonth === activeSelectedMonth
            ) {
                return prev;
            }
            return {
                ...prev,
                startMonth: activeSelectedMonth,
                endMonth: activeSelectedMonth,
                month: undefined,
            };
        });
    }, [activeSelectedMonth]);

    const handleMonthChange = useCallback(
        (nextMonth: string) => {
            autoClearedMonthForTagsRef.current = false;
            if (onChangeMonth) {
                onChangeMonth(nextMonth);
            } else {
                setUncontrolledMonth(nextMonth);
            }
            setFilter((prev) => ({
                ...prev,
                startMonth: nextMonth,
                endMonth: nextMonth,
                month: undefined,
            }));
        },
        [onChangeMonth],
    );

    // Opened from a link: show only that category's month, and bring the list
    // into view (it sits below the summary)
    const listRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!link) return;
        autoClearedMonthForTagsRef.current = false;
        setFilter({
            startMonth: link.month,
            endMonth: link.month,
            search: "",
            categoryIds: [link.categoryId],
        });
        const timer = setTimeout(() => {
            listRef.current?.scrollIntoView?.({
                behavior: prefersReducedMotion() ? "auto" : "smooth",
                block: "start",
            });
        }, 100);
        return () => clearTimeout(timer);
    }, [link]);

    // Clear manual payer filter when switching perspectives (the payer dropdown
    // is hidden in single-member view, and shared expenses paid by a partner
    // should remain visible).
    useEffect(() => {
        setFilter((prev) =>
            prev.payerId !== undefined ? { ...prev, payerId: undefined } : prev,
        );
    }, [perspective, activeMember]);

    // Stats, settlement and trends always cover a single month: the month
    // query carries no list filters (search, category, payer, shared, tags).
    // Perspective scoping is applied client-side so shared expenses paid by
    // a partner are included alongside the active member's own expenses.
    const statsMonth =
        filter.endMonth ||
        filter.startMonth ||
        filter.month ||
        activeSelectedMonth;
    const monthFilter = useMemo<ExpenseFilter>(
        () => ({ month: statsMonth }),
        [statsMonth],
    );
    const activeMonthRange = useMemo(
        () => getFilterMonthRange(filter),
        [filter],
    );
    const isSingleStatsMonth =
        activeMonthRange.startMonth === statsMonth &&
        activeMonthRange.endMonth === statsMonth;

    // Read-only: never auto-creates an empty past budget for trends
    const trendMonths = useMemo(
        () => Array.from({ length: 6 }, (_, i) => addMonths(statsMonth, i - 5)),
        [statsMonth],
    );

    // TanStack Query Cached Data Hooks
    const {
        data: expensesData,
        isPending: expensesPending,
        isPlaceholderData: expensesPlaceholder,
        isError: expensesError,
        error: expensesErrorObj,
        refetch: refetchExpenses,
    } = useExpensesQuery(monthFilter);
    const trendMonthQueries = useQueries({
        queries: trendMonths.map((m) => ({
            queryKey: keys.expenses.list({ month: m }),
            queryFn: () => financeService.getExpenses({ month: m }),
        })),
    });
    const [m0Data, m1Data, m2Data, m3Data, m4Data, m5Data] =
        trendMonthQueries.map((q) => q.data);
    const trendExpensesData = useMemo(() => {
        const seen = new Set<string>();
        const merged: Expense[] = [];
        for (const data of [m0Data, m1Data, m2Data, m3Data, m4Data, m5Data]) {
            if (!data) continue;
            for (const exp of data) {
                if (seen.has(exp.id)) continue;
                seen.add(exp.id);
                merged.push(exp);
            }
        }
        return merged;
    }, [m0Data, m1Data, m2Data, m3Data, m4Data, m5Data]);
    const { data: allExpensesData } = useAllExpensesQuery({
        enabled: isActive,
    });
    const { data: recurringItemsData } = useRecurringItemsQuery();
    const { data: categoriesData } = useCategoriesQuery();
    const { data: goalsData } = useGoalsQuery();
    const { data: baseProfilesData } = useBaseProfilesQuery();
    const { data: baseAllocationsData } = useBaseAllocationsQuery();
    const { data: trendBudgetHistory } = useBudgetHistoryQuery(trendMonths);

    const rawMonthExpenses = useMemo(() => expensesData || [], [expensesData]);
    const expenses = useMemo(
        () =>
            rawMonthExpenses.filter((e) =>
                isExpenseVisibleForPerspective(
                    e,
                    perspective,
                    activeMember?.id,
                ),
            ),
        [rawMonthExpenses, perspective, activeMember?.id],
    );
    const recurringItems = useMemo(
        () => recurringItemsData || [],
        [recurringItemsData],
    );
    const categories = useMemo(
        () =>
            categoriesData && categoriesData.length > 0
                ? categoriesData
                : isMockMode
                  ? mockCategories
                  : [],
        [categoriesData, isMockMode, mockCategories],
    );
    const goals = useMemo(() => goalsData || [], [goalsData]);
    const baseProfiles = useMemo(
        () =>
            baseProfilesData && baseProfilesData.length > 0
                ? baseProfilesData
                : isMockMode
                  ? mockBaseProfiles
                  : [],
        [baseProfilesData, isMockMode, mockBaseProfiles],
    );
    const baseAllocations = useMemo(
        () =>
            baseAllocationsData && baseAllocationsData.length > 0
                ? baseAllocationsData
                : isMockMode
                  ? mockBaseAllocations
                  : [],
        [baseAllocationsData, isMockMode, mockBaseAllocations],
    );
    const isMembersPending = !isMockMode && members.length === 0;
    const isLoading = isMembersPending || (expensesPending && !expensesData);

    const { data: settleUpsData } = useSettleUpsQuery();
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [isBulkAddOpen, setIsBulkAddOpen] = useState<boolean>(false);
    const [isSettleOpen, setIsSettleOpen] = useState<boolean>(false);
    const [openSheet, setOpenSheet] = useState<
        "trends" | "settle" | "spent" | null
    >(null);
    const [settleTargetIds, setSettleTargetIds] = useState<
        string[] | undefined
    >(undefined);

    // Month-end surplus state
    const [sweepMonth, setSweepMonth] = useState<string>("");
    const [sweepAmount, setSweepAmount] = useState<number>(0);
    const [isBankSurplusModalOpen, setIsBankSurplusModalOpen] =
        useState<boolean>(false);
    const handleOpenBankSurplus = (month: string, amount: number) => {
        setSweepMonth(month);
        setSweepAmount(amount);
        setIsBankSurplusModalOpen(true);
    };

    const handleConfirmBankSurplus = () => {
        if (sweepMonth) {
            writeSweptMonth(sweepMonth);
        }
    };

    // Handle adding an expense
    const handleExpenseAdded = async () => {
        invalidateExpenses();
    };

    // Reset all filters (resets month to currentMonth as well)
    const handleResetFilters = () => {
        autoClearedMonthForTagsRef.current = false;
        if (onChangeMonth) {
            onChangeMonth(currentMonth);
        } else {
            setUncontrolledMonth(currentMonth);
        }
        setFilter({
            startMonth: currentMonth,
            endMonth: currentMonth,
            search: "",
            categoryIds: undefined,
            categoryId: undefined,
            payerId: undefined,
            isShared: undefined,
            tags: undefined,
            tag: undefined,
        });
    };

    // Spending only: set-aside and goal-funded entries stay in the list but
    // don't count here. Member's share in single-member view so totals match
    // Left & Trends.
    const totalSpent = useMemo(() => {
        const total = withoutPlannedPayments(expenses, recurringItems).reduce(
            (acc, exp) =>
                acc +
                getMemberSpendShare(
                    exp,
                    categories,
                    activeMember?.id,
                    perspective,
                ),
            0,
        );
        return Math.round(total * 100) / 100;
    }, [expenses, recurringItems, categories, activeMember?.id, perspective]);

    const goalSpend = useMemo(
        () => summarizeGoalSpend(expenses, activeMember?.id, perspective),
        [expenses, activeMember?.id, perspective],
    );

    // Payments for yearly items, insurance and tax: their plan counts them
    const plannedSpend = useMemo(() => {
        const total = expenses
            .filter(plannedPaymentCheck(recurringItems))
            .reduce(
                (acc, exp) =>
                    acc +
                    getMemberExpenseShare(exp, activeMember?.id, perspective),
                0,
            );
        return Math.round(total * 100) / 100;
    }, [expenses, recurringItems, activeMember?.id, perspective]);
    const keptApart = goalSpend.total + plannedSpend;

    const totalShared = useMemo(() => {
        const sum = expenses
            .filter((exp) => exp.is_shared)
            .reduce(
                (acc, exp) =>
                    acc +
                    getMemberExpenseShare(exp, activeMember?.id, perspective),
                0,
            );
        return Math.round(sum * 100) / 100;
    }, [expenses, activeMember?.id, perspective]);

    // Unsettled Settlement Calculation
    const settlement = useMemo(() => {
        if (overview?.settlementSummary) {
            return overview.settlementSummary;
        }

        return calculateHouseholdSettlement(rawMonthExpenses, members);
    }, [overview, rawMonthExpenses, members]);

    const settleUps = settleUpsData?.settleUps ?? EMPTY_SETTLE_UPS;
    const isOwing = members.length >= 2 && settlement.netBalance > 0;
    const hasMoneyOwed = !isLoading && isOwing;
    // Past settle-ups stay reachable even with one member left
    const canSettle = members.length >= 2 || settleUps.length > 0;

    // Mark the unsettled shared expenses displayed in the settlement summary as settled
    const handleSettleUp = async () => {
        await runSettleLock(async () => {
            const pair = getSettlementMembers(members);
            if (!pair) return;
            const [m1, m2] = pair;
            const idsToSettle = settleTargetIds ?? settlement.expenseIds;
            if (idsToSettle && idsToSettle.length > 0) {
                const scopedSettlementExpenses =
                    allExpensesData ?? trendExpensesData;
                // Net amount and direction of just the expenses being settled
                const covered = calculateSharedExpenseSettlement(
                    scopedSettlementExpenses.filter((e) =>
                        idsToSettle.includes(e.id),
                    ),
                    m1.id,
                    m2.id,
                );
                const record =
                    covered.debtorId && covered.creditorId
                        ? {
                              payerId: covered.debtorId,
                              payeeId: covered.creditorId,
                              amount: covered.netBalance,
                          }
                        : undefined;
                await financeService.settleSharedExpenses(
                    m1.id,
                    m2.id,
                    idsToSettle,
                    record,
                );
            } else {
                await financeService.settleSharedExpenses(m1.id, m2.id);
            }
            invalidateExpenses();
            setIsSettleOpen(false);
            setSettleTargetIds(undefined);
        });
    };

    const tagSourceExpenses = useMemo(() => {
        const source =
            allExpensesData && allExpensesData.length > 0
                ? allExpensesData
                : trendExpensesData && trendExpensesData.length > 0
                  ? trendExpensesData
                  : rawMonthExpenses;
        return source.filter((e) =>
            isExpenseVisibleForPerspective(e, perspective, activeMember?.id),
        );
    }, [
        allExpensesData,
        trendExpensesData,
        rawMonthExpenses,
        perspective,
        activeMember?.id,
    ]);

    const rangeSourceExpenses = useMemo(() => {
        const source =
            allExpensesData && allExpensesData.length > 0
                ? allExpensesData
                : trendExpensesData.length > 0
                  ? trendExpensesData
                  : rawMonthExpenses;
        return source.filter((e) =>
            isExpenseVisibleForPerspective(e, perspective, activeMember?.id),
        );
    }, [
        allExpensesData,
        trendExpensesData,
        rawMonthExpenses,
        perspective,
        activeMember?.id,
    ]);

    const tagAggregates = useMemo(
        () =>
            aggregateSpendTags(
                tagSourceExpenses,
                categories,
                perspective === "household" ? null : activeMember?.id,
            ),
        [tagSourceExpenses, categories, perspective, activeMember?.id],
    );

    const handleListFilterChange = (next: ExpenseFilter) => {
        const prevTags = getFilterTags(filter);
        const nextTags = getFilterTags(next);
        const prevRange = getFilterMonthRange(filter);
        const nextRange = getFilterMonthRange(next);
        const monthChanged =
            prevRange.startMonth !== nextRange.startMonth ||
            prevRange.endMonth !== nextRange.endMonth;

        let adjusted = next;
        if (monthChanged) {
            autoClearedMonthForTagsRef.current = false;
        } else if (
            prevTags.length === 0 &&
            nextTags.length > 0 &&
            nextRange.startMonth === activeSelectedMonth &&
            nextRange.endMonth === activeSelectedMonth
        ) {
            // Tags often span multiple months: switch single month to all-time
            autoClearedMonthForTagsRef.current = true;
            adjusted = {
                ...next,
                startMonth: undefined,
                endMonth: undefined,
                month: undefined,
            };
        } else if (
            prevTags.length > 0 &&
            nextTags.length === 0 &&
            autoClearedMonthForTagsRef.current &&
            !nextRange.startMonth &&
            !nextRange.endMonth
        ) {
            autoClearedMonthForTagsRef.current = false;
            adjusted = {
                ...next,
                startMonth: activeSelectedMonth,
                endMonth: activeSelectedMonth,
                month: undefined,
            };
        }

        setFilter(adjusted);
    };

    // Single-month default narrows the already-fetched month list; bounded
    // ranges or all-time tags use their scoped/on-demand dataset newest-first.
    const listExpenses = useMemo(() => {
        if (isSingleStatsMonth) {
            return expenses.filter((e) => matchesExpenseFilter(e, filter));
        }
        return rangeSourceExpenses
            .filter((e) => matchesExpenseFilter(e, filter))
            .sort((a, b) => b.date.localeCompare(a.date));
    }, [isSingleStatsMonth, expenses, rangeSourceExpenses, filter]);

    // Handle deleting an expense
    const handleDeleteExpense = (id: string) => {
        if (deleteExpenseMutation.isPending) return;
        const exists =
            expenses.some((e) => e.id === id) ||
            listExpenses.some((e) => e.id === id);
        if (!exists) return;
        deleteExpenseMutation.mutate(id);
    };

    const tagScopeLabel = useMemo(() => {
        const { startMonth, endMonth } = activeMonthRange;
        if (!startMonth && !endMonth) return "All time";
        if (startMonth && endMonth) {
            return startMonth === endMonth
                ? formatShortMonth(startMonth)
                : `${formatShortMonth(startMonth)} – ${formatShortMonth(endMonth)}`;
        }
        return startMonth
            ? `From ${formatShortMonth(startMonth)}`
            : `Up to ${formatShortMonth(endMonth!)}`;
    }, [activeMonthRange]);

    // Spendable Budget Pacing Calculation (Dynamically adjusts daily pace & tracks monthly limits)
    // Same budget as Home and Budget, so the Spendable card matches them
    const memberIds = useMemo(() => members.map((m) => m.id), [members]);
    const { data: pacingBudget, isPending: pacingBudgetPending } =
        useBudgetDetailQuery(
            statsMonth,
            perspective,
            activeMember?.id,
            memberIds,
        );
    const isSpendableLoading =
        isLoading || (pacingBudgetPending && !pacingBudget);

    // Historical Expense Trends Calculation (6-month rolling averages & category benchmarks)
    const trendsSummary = useMemo(() => {
        const trendsSource =
            trendExpensesData && trendExpensesData.length > 0
                ? trendExpensesData
                : expenses;
        return calculateExpenseTrendsSummary(
            trendsSource,
            categories,
            recurringItems,
            perspective,
            activeMember?.id,
            statsMonth,
            6,
            {
                budgetHistory: trendBudgetHistory,
                baseProfiles,
                baseAllocations,
                currentMonthBudget: pacingBudget,
            },
        );
    }, [
        trendExpensesData,
        expenses,
        categories,
        recurringItems,
        perspective,
        activeMember,
        statsMonth,
        trendBudgetHistory,
        baseProfiles,
        baseAllocations,
        pacingBudget,
    ]);

    const spendablePacing = useMemo(() => {
        return calculateSpendablePacing({
            month: statsMonth,
            memberId: activeMember?.id,
            perspective,
            expenses,
            categories,
            recurringItems,
            baseProfiles,
            baseAllocations,
            monthlyBudget: pacingBudget ?? undefined,
        });
    }, [
        statsMonth,
        activeMember,
        perspective,
        expenses,
        categories,
        recurringItems,
        baseProfiles,
        baseAllocations,
        pacingBudget,
    ]);

    // Embedded in Spend: actions go beside the tabs (inline fallback if no slot)
    const renderEmbeddedActions = (actions: ReactNode) =>
        actionsSlot ? (
            createPortal(actions, actionsSlot)
        ) : (
            <div className="flex items-center justify-end gap-2">{actions}</div>
        );

    return (
        <div
            className={`space-y-5 ${!embedded ? "pb-20 md:pb-12" : ""} ${className}`.trim()}
        >
            {/* Header Section */}
            {!embedded ? (
                <PageHeader
                    title="Expenses"
                    actions={
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                            <MonthPicker
                                selectedMonth={activeSelectedMonth}
                                onChangeMonth={handleMonthChange}
                            />
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                <Button
                                    variant="secondary"
                                    size="lg"
                                    aria-label="+ Bulk Add"
                                    className="w-full sm:w-auto"
                                    leftIcon={
                                        <ListPlus
                                            className="h-4 w-4"
                                            strokeWidth={2.5}
                                        />
                                    }
                                    onClick={() => setIsBulkAddOpen(true)}
                                >
                                    Bulk Add
                                </Button>
                                <Button
                                    variant="primary"
                                    aria-label="+ Add Expense"
                                    className="hidden md:inline-flex"
                                    leftIcon={
                                        <Plus
                                            className="h-4 w-4"
                                            strokeWidth={2.5}
                                        />
                                    }
                                    onClick={() => setIsModalOpen(true)}
                                >
                                    Add Expense
                                </Button>
                            </div>
                        </div>
                    }
                />
            ) : (
                isActive &&
                !isPhone &&
                renderEmbeddedActions(
                    <>
                        <Button
                            variant="secondary"
                            size="sm"
                            aria-label="+ Bulk Add"
                            leftIcon={
                                <ListPlus
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2.5}
                                />
                            }
                            onClick={() => setIsBulkAddOpen(true)}
                        >
                            Bulk Add
                        </Button>
                        <Button
                            variant="primary"
                            size="sm"
                            aria-label="+ Add Expense"
                            className="hidden md:inline-flex"
                            leftIcon={
                                <Plus
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2.5}
                                />
                            }
                            onClick={() => setIsModalOpen(true)}
                        >
                            Add Expense
                        </Button>
                    </>,
                )
            )}

            {/* Mutation Error Banners */}
            {addExpenseMutation.isError && (
                <Alert
                    variant="danger"
                    title="Couldn't save expense"
                    action={
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => addExpenseMutation.reset()}
                        >
                            Dismiss
                        </Button>
                    }
                >
                    {addExpenseMutation.error?.message ||
                        "Failed to add expense."}
                </Alert>
            )}

            {deleteExpenseMutation.isError && (
                <Alert
                    variant="danger"
                    title="Couldn't delete expense"
                    action={
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => deleteExpenseMutation.reset()}
                        >
                            Dismiss
                        </Button>
                    }
                >
                    {deleteExpenseMutation.error?.message ||
                        "Failed to delete expense."}
                </Alert>
            )}

            {/* Expenses Query Error Banner */}
            {expensesError && (
                <Alert
                    variant="danger"
                    title="Couldn't load expenses"
                    action={
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void refetchExpenses()}
                        >
                            Retry
                        </Button>
                    }
                >
                    {expensesErrorObj instanceof Error
                        ? expensesErrorObj.message
                        : "Check your connection and try again."}
                </Alert>
            )}

            {/* Content Container (dimmed while loading new month or filter data) */}
            <div
                className={
                    expensesPlaceholder
                        ? "space-y-5 opacity-60 transition-opacity"
                        : "space-y-5 transition-opacity"
                }
            >
                {/* Whole-month figures, never list filters */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        {isLoading ? (
                            <SkeletonGroup label="Loading summary">
                                <Skeleton className="h-6 w-48" />
                            </SkeletonGroup>
                        ) : (
                            <div className="min-w-0">
                                <p
                                    data-testid="expenses-summary"
                                    className="text-sm leading-tight text-(--text-muted)"
                                >
                                    <CurrencyText
                                        amount={totalSpent}
                                        className="text-xl font-bold text-(--text-ink)"
                                    />{" "}
                                    spent
                                </p>
                                {keptApart > 0 && (
                                    <button
                                        type="button"
                                        data-testid="goal-spend-line"
                                        aria-haspopup="dialog"
                                        onClick={() => setOpenSheet("spent")}
                                        className="-mb-2.5 flex min-h-11 max-w-full cursor-pointer items-center gap-1 rounded-md text-left text-sm text-(--text-muted) transition-press active:scale-[0.97]"
                                    >
                                        <span>
                                            <span className="font-semibold text-(--text-ink)">
                                                +{" "}
                                                <CurrencyText
                                                    amount={keptApart}
                                                />
                                            </span>{" "}
                                            {plannedSpend === 0
                                                ? "from goals"
                                                : goalSpend.total === 0
                                                  ? "already planned"
                                                  : "goals and planned"}
                                        </span>
                                        <ChevronRight
                                            className="h-4 w-4 shrink-0"
                                            aria-hidden="true"
                                        />
                                    </button>
                                )}
                            </div>
                        )}
                        {!spendablePacing.isCurrentMonth &&
                            !isSpendableLoading &&
                            spendablePacing.spendableRemaining > 0 && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    leftIcon={
                                        <PiggyBank
                                            className="h-4 w-4"
                                            strokeWidth={2.5}
                                        />
                                    }
                                    onClick={() =>
                                        handleOpenBankSurplus(
                                            statsMonth,
                                            spendablePacing.spendableRemaining,
                                        )
                                    }
                                >
                                    Bank{" "}
                                    <CurrencyText
                                        amount={
                                            spendablePacing.spendableRemaining
                                        }
                                    />
                                </Button>
                            )}
                    </div>
                    {monthControl}
                </div>

                <div ref={listRef} className="scroll-mt-20">
                    <ExpenseListTable
                        expenses={listExpenses}
                        categories={categories}
                        members={members}
                        goals={goals}
                        recurringItems={recurringItems}
                        perspective={perspective}
                        activeMemberId={activeMember?.id ?? null}
                        filter={filter}
                        onFilterChange={handleListFilterChange}
                        onResetFilters={handleResetFilters}
                        onDeleteExpense={handleDeleteExpense}
                        onExpenseSaved={handleExpenseAdded}
                        isLoading={isLoading}
                        tagAggregates={tagAggregates}
                        tagScopeLabel={tagScopeLabel}
                        toolbarActions={
                            <>
                                <ActionStripButton
                                    aria-haspopup="dialog"
                                    icon={<TrendingUp strokeWidth={2.5} />}
                                    onClick={() => setOpenSheet("trends")}
                                >
                                    Trends
                                </ActionStripButton>
                                {canSettle && (
                                    <ActionStripButton
                                        aria-haspopup="dialog"
                                        // The amount leads the sheet itself
                                        aria-label={
                                            hasMoneyOwed
                                                ? "Settle, money owed"
                                                : undefined
                                        }
                                        icon={<Scale strokeWidth={2.5} />}
                                        dot={hasMoneyOwed}
                                        onClick={() => setOpenSheet("settle")}
                                    >
                                        Settle
                                    </ActionStripButton>
                                )}
                                {embedded && isPhone && (
                                    <ActionStripButton
                                        aria-label="+ Bulk Add"
                                        icon={<ListPlus strokeWidth={2.5} />}
                                        onClick={() => setIsBulkAddOpen(true)}
                                    >
                                        Bulk Add
                                    </ActionStripButton>
                                )}
                            </>
                        }
                    />
                </div>
            </div>

            <DetailSheet
                isOpen={isActive && openSheet === "trends"}
                onClose={() => setOpenSheet(null)}
                title="Trends"
                subtitle={formatShortMonth(statsMonth)}
                icon={<TrendingUp className="h-4 w-4" strokeWidth={2.5} />}
                data-testid="trends-sheet"
            >
                {!isSpendableLoading && (
                    <DetailRows
                        rows={[
                            {
                                label: "Left to Spend",
                                value: (
                                    <CurrencyText
                                        amount={
                                            spendablePacing.spendableRemaining
                                        }
                                        tone={
                                            spendablePacing.spendableRemaining <
                                            0
                                                ? "negative"
                                                : "inherit"
                                        }
                                    />
                                ),
                            },
                            {
                                label: "Budget",
                                value: (
                                    <CurrencyText
                                        formatted={formatSGDEstimate(
                                            spendablePacing.spendableAllocated,
                                        )}
                                    />
                                ),
                            },
                            ...(spendablePacing.isCurrentMonth
                                ? [
                                      {
                                          label: "Left per day",
                                          value: (
                                              <CurrencyText
                                                  formatted={formatSGDEstimate(
                                                      spendablePacing.dynamicDailyPace,
                                                  )}
                                              />
                                          ),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                )}
                <ExpenseTrendsCard trends={trendsSummary} />
            </DetailSheet>

            <DetailSheet
                isOpen={isActive && openSheet === "spent"}
                onClose={() => setOpenSheet(null)}
                title="Spent"
                subtitle={formatShortMonth(statsMonth)}
                icon={<ReceiptText className="h-4 w-4" strokeWidth={2.5} />}
                data-testid="spent-sheet"
            >
                <DetailRows
                    rows={[
                        {
                            id: "everyday",
                            label: "Everyday",
                            icon: (
                                <ReceiptText
                                    className="h-4 w-4"
                                    strokeWidth={2.5}
                                />
                            ),
                            value: <CurrencyText amount={totalSpent} />,
                        },
                        ...goalSpend.byGoal.map(({ goalId, amount }) => {
                            const goal = goals.find((g) => g.id === goalId);
                            return {
                                id: goalId,
                                label: goal?.title || "Goal",
                                icon: goal?.emoji || (
                                    <Target
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                ),
                                value: <CurrencyText amount={amount} />,
                            };
                        }),
                        ...(plannedSpend > 0
                            ? [
                                  {
                                      id: "planned",
                                      label: "Already planned",
                                      icon: (
                                          <Repeat
                                              className="h-4 w-4"
                                              strokeWidth={2.5}
                                          />
                                      ),
                                      value: (
                                          <CurrencyText amount={plannedSpend} />
                                      ),
                                  },
                              ]
                            : []),
                        {
                            id: "total",
                            label: "Total",
                            value: (
                                <CurrencyText amount={totalSpent + keptApart} />
                            ),
                        },
                    ]}
                />
            </DetailSheet>

            <DetailSheet
                isOpen={isActive && openSheet === "settle"}
                onClose={() => setOpenSheet(null)}
                title="Settle"
                icon={<Scale className="h-4 w-4" strokeWidth={2.5} />}
                iconBgColor="bg-(--pastel-butter-light)"
                data-testid="settle-sheet"
                footer={
                    isOwing ? (
                        <Button
                            variant="primary"
                            size="lg"
                            className="w-full"
                            onClick={() => {
                                setSettleTargetIds(settlement.expenseIds);
                                setIsSettleOpen(true);
                            }}
                        >
                            Settle Up
                        </Button>
                    ) : undefined
                }
            >
                <div>
                    <CurrencyText
                        amount={settlement.netBalance}
                        className="block text-3xl font-bold text-(--text-ink)"
                    />
                    <p className="mt-1 text-sm font-medium wrap-break-word text-(--text-muted)">
                        {!isOwing
                            ? "All settled"
                            : settlement.debtorName && settlement.creditorName
                              ? `${settlement.debtorName} → ${settlement.creditorName}`
                              : settlement.settlementText}
                    </p>
                </div>
                <DetailRows
                    rows={[
                        {
                            label:
                                statsMonth === currentMonth
                                    ? "Shared this month"
                                    : `Shared in ${formatShortMonth(statsMonth)}`,
                            value: <CurrencyText amount={totalShared} />,
                        },
                    ]}
                />
                <p className="text-xs text-(--text-muted)">
                    Split 50/50 unless you set another ratio.
                </p>
                <SettleUpHistory settleUps={settleUps} members={members} />
            </DetailSheet>

            <ConfirmModal
                isOpen={isSettleOpen}
                onClose={() => setIsSettleOpen(false)}
                onConfirm={handleSettleUp}
                isLoading={isSettling}
                title="Settle Up"
                variant="primary"
                confirmLabel="Settle"
                icon={<CheckCircle2 className="h-5 w-5" strokeWidth={2.5} />}
            >
                Mark shared expenses settled?
            </ConfirmModal>

            {/* Bulk Add Expense Modal */}
            <BulkAddExpenseModal
                isOpen={isBulkAddOpen}
                onClose={() => setIsBulkAddOpen(false)}
                onExpensesAdded={handleExpenseAdded}
                categories={categories}
                members={members}
                goals={goals}
                defaultPayerId={activeMember?.id ?? filter.payerId}
            />

            {/* Quick Add Expense Modal */}
            <ExpenseFormModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onExpenseAdded={handleExpenseAdded}
                addMutation={addExpenseMutation}
                defaultPayerId={activeMember?.id ?? filter.payerId}
                categories={categories}
                members={members}
                goals={goals}
            />

            {/* Bank as Surplus Confirmation Modal */}
            <BankSurplusModal
                isOpen={isBankSurplusModalOpen}
                onClose={() => setIsBankSurplusModalOpen(false)}
                surplusAmount={sweepAmount}
                month={sweepMonth}
                onConfirm={handleConfirmBankSurplus}
            />
        </div>
    );
}

export default ExpensesPage;
