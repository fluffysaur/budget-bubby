/**
 * Responsive Expense Transaction Ledger
 * Displays:
 * - Entries grouped by day: item, category, tag, payer, unusual split, amount
 * - Power Tools:
 *   - Sorting: Date (newest/oldest), Amount (highest/lowest), Category (A-Z), Payer
 *   - Visual sort direction indicators (chevron up/down)
 *   - Pagination: Page size selector (10, 20, 50, 100), Page navigation (Prev/Next/numbers), "Showing 1–20 of 85"
 *   - Tap a row to edit; Delete lives in the edit modal, with confirmation
 * - Two-line rows in narrow containers, columns in wide ones, so it never clips
 */

import React, {
    useState,
    useEffect,
    useCallback,
    useMemo,
    useRef,
} from "react";
import {
    Receipt,
    ChevronDown,
    ChevronUp,
    ChevronsUpDown,
    ChevronLeft,
    ChevronRight,
    ArrowUpDown,
    RotateCcw,
} from "lucide-react";
import { formatDayHeading, extractTimeFromISO } from "../../lib/dateUtils";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import { ExpenseFormModal } from "./ExpenseFormModal";
import { DeleteExpenseModal } from "./DeleteExpenseModal";
import { ExpenseRowsSkeleton } from "../ui/PageSkeletons";
import { Select, type SelectOption } from "../ui/dropdown";
import { AnimatePresence } from "motion/react";
import { prefersReducedMotion } from "../../lib/motion";
import { ExpenseRow } from "./ExpenseRow";
import { LEDGER_COLUMNS } from "./ledgerColumns";
import { emitAppEvent } from "../../lib/appEvents";
import { useGoalsQuery } from "../../hooks/finance/goals";
import { Button } from "../ui/Button";
import { ExpenseFilterBar } from "./ExpenseFilterBar";
import { Card } from "../ui/Card";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { ActiveTagSummary } from "./ActiveTagSummary";
import { getFilterTags } from "../../lib/expenseFilter";
import {
    plannedPaymentCheck,
    withoutPlannedPayments,
} from "../../lib/recurringLinks";
import type { TagAggregate } from "../../lib/spendTags";
import { isMockModeActive } from "../../services/financeService";
import type {
    Expense,
    Category,
    HouseholdMember,
    RecurringItem,
    SavingsGoal,
    ExpenseSortField,
    SortDirection,
    ExpenseFilter,
    Perspective,
} from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import {
    getExpenseCategoryForMember,
    getMemberExpenseShare,
} from "../../lib/financialFormulas";
import { StickerIcon } from "../ui/stickers/StickerIcon";

const EMPTY_GOALS: SavingsGoal[] = [];
const EMPTY_RECURRING: RecurringItem[] = [];

interface DayHeaderInfo {
    isSplit: boolean;
    isContinued: boolean;
    rangeStart: number;
    rangeEnd: number;
    totalCount: number;
}

const SORT_OPTIONS: SelectOption[] = [
    { value: "date-desc", label: "Newest" },
    { value: "date-asc", label: "Oldest" },
    { value: "amount-desc", label: "Highest" },
    { value: "amount-asc", label: "Lowest" },
    { value: "category-asc", label: "Category (A-Z)" },
    { value: "payer-asc", label: "Payer (A-Z)" },
];

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_STORAGE_KEY = "bb:expenses:pageSize";

function readStoredPageSize(): number {
    try {
        const raw = window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
        const parsed = raw === null ? NaN : parseInt(raw, 10);
        if (PAGE_SIZE_OPTIONS.some((o) => o.value === String(parsed))) {
            return parsed;
        }
    } catch {
        // Storage unavailable (private mode, blocked): use the default.
    }
    return DEFAULT_PAGE_SIZE;
}

const PAGE_SIZE_OPTIONS: SelectOption[] = [
    { value: "10", label: "10" },
    { value: "20", label: "20" },
    { value: "50", label: "50" },
    { value: "100", label: "100" },
];

export interface ExpenseListTableProps {
    expenses: Expense[];
    categories?: Category[];
    members?: HouseholdMember[];
    goals?: SavingsGoal[];
    /** Marks spends that pay one, and keeps planned ones out of day totals. */
    recurringItems?: RecurringItem[];
    perspective?: Perspective;
    activeMemberId?: string | null;
    onDeleteExpense?: (id: string) => Promise<void> | void;
    onEditExpense?: (expense: Expense) => void;
    onExpenseSaved?: (expense: Expense) => void;
    isLoading?: boolean;
    sortBy?: ExpenseSortField;
    sortOrder?: SortDirection;
    onSortChange?: (field: ExpenseSortField, order: SortDirection) => void;
    currentPage?: number;
    pageSize?: number;
    onPageChange?: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
    filter?: ExpenseFilter;
    onFilterChange?: (newFilter: ExpenseFilter) => void;
    onResetFilters?: () => void;
    tagAggregates?: TagAggregate[];
    /** Date range the tag summary covers, e.g. "All time". */
    tagScopeLabel?: string;
    /** Buttons to show beside Filter. */
    toolbarActions?: React.ReactNode;
}

export function ExpenseListTable({
    expenses,
    categories: propCategories,
    members: propMembers,
    goals: propGoals,
    recurringItems = EMPTY_RECURRING,
    perspective: propPerspective,
    activeMemberId: propActiveMemberId,
    onDeleteExpense,
    onEditExpense,
    onExpenseSaved,
    isLoading = false,
    sortBy: propSortBy,
    sortOrder: propSortOrder,
    onSortChange,
    currentPage: propCurrentPage,
    pageSize: propPageSize,
    onPageChange,
    onPageSizeChange,
    filter,
    onFilterChange,
    onResetFilters,
    tagAggregates,
    tagScopeLabel,
    toolbarActions,
}: ExpenseListTableProps) {
    const isMock = isMockModeActive();
    const household = useOptionalHousehold();
    const resolvedPerspective =
        propPerspective ?? household?.perspective ?? "household";
    const resolvedActiveMemberId =
        propActiveMemberId !== undefined
            ? propActiveMemberId
            : (household?.activeMember?.id ?? null);
    const isPersonalView =
        resolvedPerspective !== "household" && Boolean(resolvedActiveMemberId);
    // Personal view counts this member's share; the household counts it all
    const shareMemberId = isPersonalView ? resolvedActiveMemberId : null;
    const getAmount = useCallback(
        (expense: Expense) =>
            getMemberExpenseShare(
                expense,
                shareMemberId ?? undefined,
                shareMemberId ?? "household",
            ),
        [shareMemberId],
    );
    const { categories: mockCategories, members: mockMembers } =
        useLazyMockDefaults(isMock && (!propCategories || !propMembers));
    const categories = useMemo(
        () => propCategories ?? (isMock ? mockCategories : []),
        [propCategories, isMock, mockCategories],
    );
    const members = useMemo(
        () => propMembers ?? (isMock ? mockMembers : []),
        [propMembers, isMock, mockMembers],
    );
    // Goals for Goal Spend badges (cached query, so mutations refresh them)
    const hasPropGoals = Boolean(propGoals && propGoals.length > 0);
    const goalsQuery = useGoalsQuery({ enabled: !hasPropGoals });
    const internalGoals = useMemo(
        () => (hasPropGoals ? propGoals! : (goalsQuery.data ?? EMPTY_GOALS)),
        [hasPropGoals, propGoals, goalsQuery.data],
    );
    const goalsError = goalsQuery.error;
    useEffect(() => {
        if (!goalsError) return;
        emitAppEvent("app:error", {
            title: "Couldn't load goals",
            subtitle: goalsError.message || "Goal badges may be missing.",
        });
    }, [goalsError]);
    // Internal sort state (fallback if uncontrolled)
    const [internalSortBy, setInternalSortBy] =
        useState<ExpenseSortField | null>(propSortBy || null);
    const [internalSortOrder, setInternalSortOrder] = useState<SortDirection>(
        propSortOrder || "desc",
    );

    // Internal pagination state (fallback if uncontrolled)
    const [internalCurrentPage, setInternalCurrentPage] = useState<number>(1);
    const [internalPageSize, setInternalPageSize] =
        useState<number>(readStoredPageSize);
    const tableTopRef = useRef<HTMLDivElement>(null);

    // Active modal targets
    const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
    const [deletingExpense, setDeletingExpense] = useState<Expense | null>(
        null,
    );

    const activeSortBy = propSortBy ?? internalSortBy;
    const activeSortOrder = propSortOrder ?? internalSortOrder;
    const activeCurrentPage = propCurrentPage ?? internalCurrentPage;
    const activePageSize = propPageSize ?? internalPageSize;

    // Payer sort is hidden in individual view; reset to default if it was active
    useEffect(() => {
        if (!isPersonalView || activeSortBy !== "payer") return;
        if (onSortChange) {
            onSortChange("date", "desc");
        } else {
            setInternalSortBy(null);
            setInternalSortOrder("desc");
        }
    }, [isPersonalView, activeSortBy, onSortChange]);

    // Back to page 1 whenever search, filters or sort change, so a narrowed
    // list never opens on a stale later page. (Controlled pages are the
    // parent's job.)
    const listQueryKey = `${JSON.stringify(filter ?? {})}|${activeSortBy ?? ""}|${activeSortOrder}`;
    const [prevListQueryKey, setPrevListQueryKey] = useState(listQueryKey);
    if (prevListQueryKey !== listQueryKey) {
        setPrevListQueryKey(listQueryKey);
        setInternalCurrentPage(1);
    }

    const handleSort = (field: ExpenseSortField) => {
        const newOrder: SortDirection =
            activeSortBy === field
                ? activeSortOrder === "asc"
                    ? "desc"
                    : "asc"
                : field === "date" || field === "amount"
                  ? "desc"
                  : "asc";

        if (onSortChange) {
            onSortChange(field, newOrder);
        } else {
            setInternalSortBy(field);
            setInternalSortOrder(newOrder);
        }
    };

    const scrollToTableTopIfNeeded = useCallback(() => {
        const el = tableTopRef.current;
        if (!el) return;
        const scroller = el.closest("main");
        const header = document.querySelector("header");
        const headerBottom = header
            ? header.getBoundingClientRect().bottom
            : 64;
        const rect = el.getBoundingClientRect();
        if (rect.top < headerBottom) {
            if (scroller) {
                const targetTop = Math.max(
                    0,
                    scroller.scrollTop + (rect.top - headerBottom) - 12,
                );
                if (typeof scroller.scrollTo === "function") {
                    scroller.scrollTo({
                        top: targetTop,
                        behavior: prefersReducedMotion() ? "instant" : "smooth",
                    });
                } else {
                    scroller.scrollTop = targetTop;
                }
            } else if (typeof el.scrollIntoView === "function") {
                el.scrollIntoView({
                    behavior: prefersReducedMotion() ? "instant" : "smooth",
                    block: "nearest",
                });
            }
        }
    }, []);

    const handlePageChange = (page: number) => {
        if (onPageChange) {
            onPageChange(page);
        } else {
            setInternalCurrentPage(page);
        }
        scrollToTableTopIfNeeded();
    };

    const handlePageSizeChange = (newSize: number) => {
        try {
            window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(newSize));
        } catch {
            // Ignore storage failures; the choice still applies this session.
        }
        if (onPageSizeChange) {
            onPageSizeChange(newSize);
        } else {
            setInternalPageSize(newSize);
            setInternalCurrentPage(1);
        }
    };

    const getCategory = useCallback(
        (catId?: string | null): Category | undefined => {
            if (!catId) return undefined;
            return categories.find((c) => c.id === catId);
        },
        [categories],
    );

    const getGoal = useCallback(
        (goalId?: string | null): SavingsGoal | undefined => {
            if (!goalId) return undefined;
            return internalGoals.find((g) => g.id === goalId);
        },
        [internalGoals],
    );

    const getMember = useCallback(
        (memberId: string): HouseholdMember | undefined => {
            return members.find((m) => m.id === memberId);
        },
        [members],
    );

    // Sort expenses (preserves input order by default unless sort is active)
    const sortedExpenses = useMemo(() => {
        const list = [...expenses];
        if (!activeSortBy) return list;
        list.sort((a, b) => {
            let comparison = 0;
            if (activeSortBy === "date") {
                comparison = a.date.localeCompare(b.date);
                if (comparison === 0) {
                    const timeA =
                        a.time ||
                        (a.created_at ? extractTimeFromISO(a.created_at) : "");
                    const timeB =
                        b.time ||
                        (b.created_at ? extractTimeFromISO(b.created_at) : "");
                    comparison = timeA.localeCompare(timeB);
                }
                if (comparison === 0 && a.created_at && b.created_at) {
                    comparison = a.created_at.localeCompare(b.created_at);
                }
            } else if (activeSortBy === "amount") {
                comparison = getAmount(a) - getAmount(b);
            } else if (activeSortBy === "category") {
                const catIdA = isPersonalView
                    ? getExpenseCategoryForMember(a, resolvedActiveMemberId)
                    : a.category_id;
                const catIdB = isPersonalView
                    ? getExpenseCategoryForMember(b, resolvedActiveMemberId)
                    : b.category_id;
                const catA = a.goal_id
                    ? getGoal(a.goal_id)?.title || "Goal"
                    : getCategory(catIdA)?.name || "";
                const catB = b.goal_id
                    ? getGoal(b.goal_id)?.title || "Goal"
                    : getCategory(catIdB)?.name || "";
                comparison = catA.localeCompare(catB);
            } else if (activeSortBy === "payer") {
                const payerA =
                    getMember(a.payer_id)?.display_name || a.payer_id;
                const payerB =
                    getMember(b.payer_id)?.display_name || b.payer_id;
                comparison = payerA.localeCompare(payerB);
            }
            return activeSortOrder === "desc" ? -comparison : comparison;
        });
        return list;
    }, [
        expenses,
        activeSortBy,
        activeSortOrder,
        isPersonalView,
        resolvedActiveMemberId,
        getAmount,
        getCategory,
        getGoal,
        getMember,
    ]);

    // Paginate sorted items
    const totalItems = sortedExpenses.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / activePageSize));
    const validCurrentPage = Math.min(
        Math.max(1, activeCurrentPage),
        totalPages,
    );
    const pageStart = (validCurrentPage - 1) * activePageSize;

    const paginatedExpenses = useMemo(() => {
        return sortedExpenses.slice(pageStart, pageStart + activePageSize);
    }, [sortedExpenses, pageStart, activePageSize]);

    const startIndex = totalItems === 0 ? 0 : pageStart + 1;
    const endIndex = Math.min(totalItems, validCurrentPage * activePageSize);

    // Render sort header icon
    const getAriaSort = (
        field: ExpenseSortField,
    ): "ascending" | "descending" | "none" => {
        if (activeSortBy !== field) return "none";
        return activeSortOrder === "asc" ? "ascending" : "descending";
    };

    const renderSortIcon = (field: ExpenseSortField) => {
        if (activeSortBy !== field) {
            return (
                <ChevronsUpDown
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-(--text-faint) opacity-60 ml-1 inline"
                />
            );
        }
        return activeSortOrder === "asc" ? (
            <ChevronUp
                aria-hidden="true"
                className="h-3.5 w-3.5 text-(--text-ink) ml-1 inline"
            />
        ) : (
            <ChevronDown
                aria-hidden="true"
                className="h-3.5 w-3.5 text-(--text-ink) ml-1 inline"
            />
        );
    };

    const selectedTags = useMemo(() => getFilterTags(filter), [filter]);

    // Day headings only make sense while the ledger is in date order
    const isGroupedByDay = !activeSortBy || activeSortBy === "date";
    // Totals cover the whole day, including rows on other pages
    const dayTotals = useMemo(() => {
        const totals = new Map<string, number>();
        for (const e of withoutPlannedPayments(expenses, recurringItems)) {
            totals.set(e.date, (totals.get(e.date) ?? 0) + getAmount(e));
        }
        return totals;
    }, [expenses, recurringItems, getAmount]);

    const getRecurringMark = useMemo(() => {
        const ids = new Set(recurringItems.map((item) => item.id));
        const isPlanned = plannedPaymentCheck(recurringItems);
        return (expense: Expense) => {
            const id = expense.recurring_item_id;
            if (!id || expense.goal_id || !ids.has(id)) return undefined;
            return isPlanned(expense) ? "planned" : "counted";
        };
    }, [recurringItems]);

    const dayHeadersByPageIndex = useMemo(() => {
        const map = new Map<number, DayHeaderInfo>();
        if (!isGroupedByDay || paginatedExpenses.length === 0) return map;

        for (let index = 0; index < paginatedExpenses.length; index++) {
            const date = paginatedExpenses[index].date;
            if (index > 0 && date === paginatedExpenses[index - 1].date) {
                continue;
            }

            const globalStart = pageStart + index;
            let visibleCount = 1;
            while (
                index + visibleCount < paginatedExpenses.length &&
                paginatedExpenses[index + visibleCount].date === date
            ) {
                visibleCount++;
            }

            let beforeCount = 0;
            while (
                globalStart - 1 - beforeCount >= 0 &&
                sortedExpenses[globalStart - 1 - beforeCount].date === date
            ) {
                beforeCount++;
            }

            let afterCount = 0;
            while (
                globalStart + visibleCount + afterCount <
                    sortedExpenses.length &&
                sortedExpenses[globalStart + visibleCount + afterCount].date ===
                    date
            ) {
                afterCount++;
            }

            const totalCount = beforeCount + visibleCount + afterCount;
            const isContinued = beforeCount > 0;
            const isSplit = beforeCount > 0 || afterCount > 0;

            map.set(index, {
                isSplit,
                isContinued,
                rangeStart: beforeCount + 1,
                rangeEnd: beforeCount + visibleCount,
                totalCount,
            });
        }

        return map;
    }, [isGroupedByDay, paginatedExpenses, pageStart, sortedExpenses]);

    const openEditor = (expense: Expense) => {
        onEditExpense?.(expense);
        setEditingExpense(expense);
    };

    return (
        <div ref={tableTopRef} className="space-y-4">
            {filter && onFilterChange ? (
                <ExpenseFilterBar
                    filter={filter}
                    onFilterChange={onFilterChange}
                    onReset={onResetFilters}
                    onSortReset={() => {
                        if (onSortChange) {
                            onSortChange("date", "desc");
                        } else {
                            setInternalSortBy(null);
                            setInternalSortOrder("desc");
                        }
                    }}
                    categories={categories}
                    members={members}
                    sortBy={activeSortBy}
                    sortOrder={activeSortOrder}
                    onSortChange={(field, order) => {
                        if (onSortChange) {
                            onSortChange(field, order);
                        } else {
                            setInternalSortBy(field);
                            setInternalSortOrder(order);
                        }
                    }}
                    hidePayerFilter={isPersonalView}
                    tagAggregates={tagAggregates}
                    actions={toolbarActions}
                    resultCount={isLoading ? undefined : expenses.length}
                />
            ) : (
                /* Fallback Mobile Sort Bar when standalone without filter toolbar */
                <div className="sm:hidden flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-(--text-muted)">
                        <ArrowUpDown className="h-3.5 w-3.5" />
                        <span className="font-semibold">Sort by:</span>
                    </div>
                    <Select
                        aria-label="Sort ledger"
                        value={
                            activeSortBy
                                ? `${activeSortBy}-${activeSortOrder}`
                                : ""
                        }
                        onValueChange={(value) => {
                            if (!value) {
                                if (!onSortChange) setInternalSortBy(null);
                                return;
                            }
                            const [field, order] = value.split("-") as [
                                ExpenseSortField,
                                SortDirection,
                            ];
                            if (onSortChange) {
                                onSortChange(field, order);
                            } else {
                                setInternalSortBy(field);
                                setInternalSortOrder(order);
                            }
                        }}
                        options={SORT_OPTIONS}
                        placeholder="Default order"
                        clearable
                        sizeVariant="sm"
                        containerClassName="w-auto"
                    />
                </div>
            )}

            {/* Main Ledger Container */}
            <Card padding="none" className="overflow-hidden">
                {selectedTags.length > 0 && !isLoading && (
                    <ActiveTagSummary
                        expenses={expenses}
                        categories={categories}
                        memberId={shareMemberId}
                        scopeLabel={tagScopeLabel}
                    />
                )}

                {/* Ledger Body: Skeleton, Empty State or Table + Cards */}
                {isLoading ? (
                    <ExpenseRowsSkeleton />
                ) : expenses.length === 0 ? (
                    <EmptyStateCard
                        compact
                        variant="white"
                        className="border-0 py-10"
                        illustration={
                            <StickerIcon icon={Receipt} className="h-14 w-14" />
                        }
                        title="No Expenses"
                        description="Clear filters or add an expense."
                        action={
                            onResetFilters && (
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={onResetFilters}
                                    leftIcon={
                                        <RotateCcw className="h-3.5 w-3.5" />
                                    }
                                >
                                    Reset Filters
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <div className="@container">
                            <div
                                role="table"
                                aria-label="Expenses"
                                className="text-xs text-(--text-ink)"
                            >
                                <div role="rowgroup">
                                    <div
                                        role="row"
                                        className={`hidden items-center px-4 pt-4 pb-3 text-[11px] font-bold uppercase tracking-wider text-(--text-muted) select-none @min-[45rem]:grid ${LEDGER_COLUMNS}`}
                                    >
                                        <span role="columnheader">
                                            <span className="sr-only">
                                                Category icon
                                            </span>
                                        </span>
                                        <span role="columnheader">Item</span>
                                        <span
                                            role="columnheader"
                                            aria-sort={getAriaSort("category")}
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleSort("category")
                                                }
                                                className="inline-flex cursor-pointer items-center font-bold uppercase tracking-wider transition-colors hover:text-(--text-ink)"
                                            >
                                                Category{" "}
                                                {renderSortIcon("category")}
                                            </button>
                                        </span>
                                        <span role="columnheader">Tags</span>
                                        <span
                                            role="columnheader"
                                            aria-sort={getAriaSort("payer")}
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleSort("payer")
                                                }
                                                className="inline-flex cursor-pointer items-center font-bold uppercase tracking-wider transition-colors hover:text-(--text-ink)"
                                            >
                                                Payer {renderSortIcon("payer")}
                                            </button>
                                        </span>
                                        <span
                                            role="columnheader"
                                            aria-sort={getAriaSort("amount")}
                                            className="flex justify-end"
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleSort("amount")
                                                }
                                                className="inline-flex cursor-pointer items-center justify-end font-bold uppercase tracking-wider transition-colors hover:text-(--text-ink)"
                                            >
                                                Amount{" "}
                                                {renderSortIcon("amount")}
                                            </button>
                                        </span>
                                        <span role="columnheader">
                                            <span className="sr-only">
                                                Edit
                                            </span>
                                        </span>
                                    </div>
                                </div>

                                <div
                                    key={`page-${validCurrentPage}-${activePageSize}`}
                                    role="rowgroup"
                                >
                                    <AnimatePresence initial={false}>
                                        {paginatedExpenses.map(
                                            (expense, index) => {
                                                const dayHeader =
                                                    dayHeadersByPageIndex.get(
                                                        index,
                                                    );
                                                const sliceLabel =
                                                    dayHeader?.isSplit
                                                        ? dayHeader.rangeStart ===
                                                          dayHeader.rangeEnd
                                                            ? `${dayHeader.rangeStart} of ${dayHeader.totalCount}`
                                                            : `${dayHeader.rangeStart}–${dayHeader.rangeEnd} of ${dayHeader.totalCount}`
                                                        : null;
                                                const effectiveCategoryId =
                                                    isPersonalView
                                                        ? getExpenseCategoryForMember(
                                                              expense,
                                                              resolvedActiveMemberId,
                                                          )
                                                        : expense.category_id;
                                                const partnerCategory =
                                                    !isPersonalView &&
                                                    expense.is_shared &&
                                                    expense.partner_category_id !==
                                                        expense.category_id
                                                        ? getCategory(
                                                              expense.partner_category_id,
                                                          )
                                                        : undefined;

                                                return (
                                                    <div key={expense.id}>
                                                        {dayHeader && (
                                                            <div
                                                                role="row"
                                                                data-testid="expense-day"
                                                                className="flex items-center justify-between gap-3 px-3 pt-4 pb-1 text-xs font-medium [&+*]:border-t-0 text-(--text-muted) sm:px-4"
                                                            >
                                                                <span
                                                                    role="rowheader"
                                                                    className="min-w-0"
                                                                >
                                                                    {sliceLabel ? (
                                                                        <MetaList
                                                                            nowrap
                                                                            items={[
                                                                                formatDayHeading(
                                                                                    expense.date,
                                                                                ),
                                                                                <span
                                                                                    key="slice"
                                                                                    className="font-num font-semibold normal-case tracking-normal text-(--text-faint)"
                                                                                >
                                                                                    {
                                                                                        sliceLabel
                                                                                    }
                                                                                </span>,
                                                                            ]}
                                                                        />
                                                                    ) : (
                                                                        formatDayHeading(
                                                                            expense.date,
                                                                        )
                                                                    )}
                                                                </span>
                                                                <span
                                                                    role="cell"
                                                                    className="shrink-0"
                                                                >
                                                                    {dayHeader.isContinued ? (
                                                                        <span className="font-medium text-(--text-faint)">
                                                                            Continued
                                                                        </span>
                                                                    ) : (
                                                                        <CurrencyText
                                                                            className="font-semibold"
                                                                            amount={
                                                                                dayTotals.get(
                                                                                    expense.date,
                                                                                ) ??
                                                                                0
                                                                            }
                                                                        />
                                                                    )}
                                                                </span>
                                                            </div>
                                                        )}
                                                        <ExpenseRow
                                                            expense={expense}
                                                            category={getCategory(
                                                                effectiveCategoryId,
                                                            )}
                                                            partnerCategory={
                                                                partnerCategory
                                                            }
                                                            goal={getGoal(
                                                                expense.goal_id,
                                                            )}
                                                            payer={getMember(
                                                                expense.payer_id,
                                                            )}
                                                            recurring={getRecurringMark(
                                                                expense,
                                                            )}
                                                            shareMemberId={
                                                                shareMemberId
                                                            }
                                                            filterTags={
                                                                selectedTags
                                                            }
                                                            onOpen={openEditor}
                                                        />
                                                    </div>
                                                );
                                            },
                                        )}
                                    </AnimatePresence>
                                </div>
                            </div>
                        </div>

                        {/* Pagination & Counter Footer */}
                        <div className="flex flex-col gap-3 border-t border-(--border-subtle) px-4 py-3 text-xs sm:flex-row sm:items-center">
                            {/* Counter + page size (own row below sm) */}
                            <div className="flex min-w-0 items-center justify-between gap-3 sm:contents">
                                <div className="min-w-0 text-(--text-muted) font-medium sm:mr-auto">
                                    Showing{" "}
                                    <span className="font-num font-bold text-(--text-ink)">
                                        {startIndex}–{endIndex}
                                    </span>{" "}
                                    of{" "}
                                    <span className="font-num font-bold text-(--text-ink)">
                                        {totalItems}
                                    </span>
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="text-(--text-muted) font-medium hidden sm:inline">
                                        Per page:
                                    </span>
                                    <Select
                                        aria-label="Select page size"
                                        value={String(activePageSize)}
                                        onValueChange={(v) =>
                                            handlePageSizeChange(
                                                parseInt(v, 10),
                                            )
                                        }
                                        options={PAGE_SIZE_OPTIONS}
                                        sizeVariant="sm"
                                        containerClassName="w-auto"
                                        className="py-1 text-xs font-semibold"
                                    />
                                </div>
                            </div>

                            {/* Prev / Next with compact "3 / 6" below sm, numbered buttons at sm+ */}
                            <div className="order-first flex min-w-0 items-center justify-between gap-1.5 sm:order-none sm:justify-start">
                                <button
                                    type="button"
                                    onClick={() =>
                                        handlePageChange(validCurrentPage - 1)
                                    }
                                    disabled={validCurrentPage <= 1}
                                    aria-label="Previous page"
                                    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-(--text-ink) transition-press hover:bg-(--bg-cream) active:scale-[0.94] disabled:pointer-events-none disabled:opacity-40"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>

                                <span
                                    aria-label={`Page ${validCurrentPage} of ${totalPages}`}
                                    aria-live="polite"
                                    role="status"
                                    className="font-num text-sm font-bold text-(--text-ink) sm:hidden"
                                >
                                    {validCurrentPage} / {totalPages}
                                </span>

                                {/* Dynamic Page Numbers */}
                                <div className="hidden items-center gap-1.5 sm:flex">
                                    {Array.from(
                                        { length: totalPages },
                                        (_, idx) => idx + 1,
                                    )
                                        .filter(
                                            (p) =>
                                                p === 1 ||
                                                p === totalPages ||
                                                Math.abs(
                                                    p - validCurrentPage,
                                                ) <= 1,
                                        )
                                        .map((p, index, array) => {
                                            const prevPage = array[index - 1];
                                            const hasGap =
                                                prevPage && p - prevPage > 1;

                                            return (
                                                <React.Fragment key={p}>
                                                    {hasGap && (
                                                        <span className="px-1 text-(--text-muted)">
                                                            …
                                                        </span>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handlePageChange(p)
                                                        }
                                                        aria-label={`Page ${p}`}
                                                        aria-current={
                                                            p ===
                                                            validCurrentPage
                                                                ? "page"
                                                                : undefined
                                                        }
                                                        className={`relative h-8 w-8 cursor-pointer rounded-full font-num text-xs font-semibold transition-press after:absolute after:-inset-2 after:content-[''] active:scale-[0.94] ${
                                                            p ===
                                                            validCurrentPage
                                                                ? "bg-(--selected) text-(--text-on-pastel)"
                                                                : "text-(--text-ink) hover:bg-(--bg-cream)"
                                                        }`}
                                                    >
                                                        {p}
                                                    </button>
                                                </React.Fragment>
                                            );
                                        })}
                                </div>

                                <button
                                    type="button"
                                    onClick={() =>
                                        handlePageChange(validCurrentPage + 1)
                                    }
                                    disabled={validCurrentPage >= totalPages}
                                    aria-label="Next page"
                                    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-(--text-ink) transition-press hover:bg-(--bg-cream) active:scale-[0.94] disabled:pointer-events-none disabled:opacity-40"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </Card>

            {/* Edit Expense Modal */}
            {editingExpense && (
                <ExpenseFormModal
                    isOpen={Boolean(editingExpense)}
                    onClose={() => setEditingExpense(null)}
                    expense={editingExpense}
                    onDelete={setDeletingExpense}
                    categories={categories}
                    members={members}
                    goals={internalGoals}
                    onExpenseUpdated={(updated) => {
                        onExpenseSaved?.(updated);
                        setEditingExpense(null);
                    }}
                />
            )}

            {/* Delete Expense Modal */}
            {deletingExpense && (
                <DeleteExpenseModal
                    isOpen={Boolean(deletingExpense)}
                    onClose={() => setDeletingExpense(null)}
                    expense={deletingExpense}
                    categories={categories}
                    members={members}
                    onDeleted={(deletedId) => {
                        onDeleteExpense?.(deletedId);
                        setDeletingExpense(null);
                        setEditingExpense(null);
                    }}
                />
            )}
        </div>
    );
}

export default ExpenseListTable;
