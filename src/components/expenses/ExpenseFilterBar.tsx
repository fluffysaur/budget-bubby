/**
 * Expense Filter Bar
 * Allows filtering and sorting expense ledger by:
 * - Search keyword (merchant / item description / remarks) with instant dismiss button
 * - Mobile-friendly compact sub-bar with Filter drawer toggle & Sort selector
 * - Inline collapsible drawer for Category, Payer, Type/Split, and Month selectors
 * - Dismissible active filter chips strip
 * - Responsive desktop layout with inline Search, Sort, and filter grid
 * - "Clear all" text button (in the chips row) when search, filters or sort are active
 */

import {
    useState,
    useMemo,
    useRef,
    useEffect,
    useCallback,
    type ChangeEvent,
} from "react";
import {
    Search,
    Filter,
    ArrowUpDown,
    ChevronDown,
    ChevronUp,
    X,
} from "lucide-react";
import type {
    Category,
    HouseholdMember,
    ExpenseFilter,
    ExpenseSortField,
    SortDirection,
} from "../../types/finance";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import { isMockModeActive } from "../../services/financeService";
import {
    MultiSelect,
    Select,
    categoryToSelectOption,
    memberToSelectOption,
    type SelectOption,
} from "../ui/dropdown";
import {
    getFilterCategoryIds,
    getFilterMonthRange,
    getFilterTags,
} from "../../lib/expenseFilter";
import type { TagAggregate } from "../../lib/spendTags";
import { CurrencyText } from "../ui/CurrencyText";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { addMonths, formatShortMonth } from "../../lib/dateUtils";
import { useCurrentMonth } from "../../hooks/useCurrentMonth";

export const EXPENSE_SEARCH_DEBOUNCE_MS = 250;

const SORT_OPTIONS: SelectOption[] = [
    { value: "date-desc", label: "Newest" },
    { value: "date-asc", label: "Oldest" },
    { value: "amount-desc", label: "Highest" },
    { value: "amount-asc", label: "Lowest" },
    { value: "category-asc", label: "Category" },
    { value: "payer-asc", label: "Payer" },
];

const SHARED_OPTIONS: SelectOption[] = [
    { value: "all", label: "All Expenses" },
    { value: "shared", label: "Shared (50/50)" },
    { value: "personal", label: "Personal Only" },
];

export interface ExpenseFilterBarProps {
    filter: ExpenseFilter;
    onFilterChange: (newFilter: ExpenseFilter) => void;
    categories?: Category[];
    members?: HouseholdMember[];
    onReset?: () => void;
    /** Restores the default sort order (used by "Clear all"). */
    onSortReset?: () => void;
    className?: string;
    sortBy?: ExpenseSortField | null;
    sortOrder?: SortDirection;
    onSortChange?: (field: ExpenseSortField, order: SortDirection) => void;
    embeddedInCard?: boolean;
    /** Hides the payer filter & sort option (used in individual view where payer is fixed). */
    hidePayerFilter?: boolean;
    /** Aggregated tag totals for the Tags MultiSelect. */
    tagAggregates?: TagAggregate[];
    /** Available 'YYYY-MM' months (newest first) for From/To selectors. */
    availableMonths?: string[];
}

export function ExpenseFilterBar({
    filter,
    onFilterChange,
    categories: propCategories,
    members: propMembers,
    onReset,
    onSortReset,
    className = "",
    sortBy,
    sortOrder = "desc",
    onSortChange,
    embeddedInCard = false,
    hidePayerFilter = false,
    tagAggregates = [],
    availableMonths,
}: ExpenseFilterBarProps) {
    const isMock = isMockModeActive();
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
    const categoryOptions = useMemo<SelectOption[]>(
        () => categories.map(categoryToSelectOption),
        [categories],
    );
    const payerOptions = useMemo<SelectOption[]>(
        () => members.map(memberToSelectOption),
        [members],
    );
    const showPayerFilter = !hidePayerFilter && members.length > 0;
    const sortOptions = useMemo(
        () =>
            hidePayerFilter
                ? SORT_OPTIONS.filter((o) => !o.value.startsWith("payer-"))
                : SORT_OPTIONS,
        [hidePayerFilter],
    );
    const selectedCategoryIds = useMemo(
        () => getFilterCategoryIds(filter),
        [filter],
    );
    const selectedTags = useMemo(() => getFilterTags(filter), [filter]);
    const { startMonth, endMonth } = useMemo(
        () => getFilterMonthRange(filter),
        [filter],
    );
    const tagOptions = useMemo<SelectOption[]>(
        () =>
            tagAggregates.map((item) => ({
                value: item.tag,
                label: `#${item.tag}`,
                badge: (
                    <CurrencyText
                        amount={item.totalAmount}
                        size="sm"
                        tone="muted"
                        autoShrink={false}
                    />
                ),
            })),
        [tagAggregates],
    );
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
    const currentMonth = useCurrentMonth();

    const monthOptions = useMemo<SelectOption[]>(() => {
        const set = new Set<string>();
        if (availableMonths && availableMonths.length > 0) {
            for (const m of availableMonths) set.add(m);
        } else {
            for (let i = 0; i < 24; i++) {
                set.add(addMonths(currentMonth, -i));
            }
        }
        if (startMonth) set.add(startMonth);
        if (endMonth) set.add(endMonth);
        return Array.from(set)
            .sort((a, b) => b.localeCompare(a))
            .map((m) => ({
                value: m,
                label: formatShortMonth(m),
            }));
    }, [availableMonths, currentMonth, startMonth, endMonth]);

    const [searchText, setSearchText] = useState<string>(filter.search || "");
    const [prevPropSearch, setPrevPropSearch] = useState<string>(
        filter.search || "",
    );
    if ((filter.search || "") !== prevPropSearch) {
        setPrevPropSearch(filter.search || "");
        setSearchText(filter.search || "");
    }

    const latestRef = useRef({ filter, onFilterChange });

    useEffect(() => {
        latestRef.current = { filter, onFilterChange };
    });

    useEffect(() => {
        const currentSearch = latestRef.current.filter.search || "";
        if (searchText === currentSearch) return;
        const timer = setTimeout(() => {
            latestRef.current.onFilterChange({
                ...latestRef.current.filter,
                search: searchText,
            });
        }, EXPENSE_SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [searchText]);

    const handleSortValueChange = (value: string) => {
        if (!value) {
            onSortChange?.("date", "desc");
            return;
        }
        const [field, order] = value.split("-") as [
            ExpenseSortField,
            SortDirection,
        ];
        onSortChange?.(field, order);
    };

    const handleSearchChange = (e: ChangeEvent<HTMLInputElement>) => {
        setSearchText(e.target.value);
    };

    const handleClearSearch = useCallback(() => {
        setSearchText("");
        onFilterChange({ ...filter, search: "" });
    }, [filter, onFilterChange]);

    const handleCategoryChange = useCallback(
        (values: string[]) => {
            onFilterChange({
                ...filter,
                categoryIds: values.length > 0 ? values : undefined,
                categoryId: undefined,
            });
        },
        [filter, onFilterChange],
    );

    const handlePayerChange = (value: string) => {
        onFilterChange({
            ...filter,
            payerId: value ? value : undefined,
        });
    };

    const handleSharedChange = (val: string) => {
        let isShared: boolean | undefined = undefined;
        if (val === "shared") isShared = true;
        if (val === "personal") isShared = false;

        onFilterChange({
            ...filter,
            isShared,
        });
    };

    const handleTagsChange = useCallback(
        (values: string[]) => {
            onFilterChange({
                ...filter,
                tags: values.length > 0 ? values : undefined,
                tag: undefined,
            });
        },
        [filter, onFilterChange],
    );

    const handleStartMonthChange = useCallback(
        (value: string) => {
            const nextStart = value || undefined;
            const nextEnd =
                nextStart && endMonth && nextStart > endMonth
                    ? nextStart
                    : endMonth;
            onFilterChange({
                ...filter,
                startMonth: nextStart,
                endMonth: nextEnd,
                month: undefined,
            });
        },
        [filter, endMonth, onFilterChange],
    );

    const handleEndMonthChange = useCallback(
        (value: string) => {
            const nextEnd = value || undefined;
            const nextStart =
                nextEnd && startMonth && nextEnd < startMonth
                    ? nextEnd
                    : startMonth;
            onFilterChange({
                ...filter,
                startMonth: nextStart,
                endMonth: nextEnd,
                month: undefined,
            });
        },
        [filter, startMonth, onFilterChange],
    );

    const handleResetClick = () => {
        setSearchText("");
        if (isSortActive) {
            if (onSortReset) onSortReset();
            else onSortChange?.("date", "desc");
        }
        if (onReset) {
            onReset();
        } else {
            onFilterChange({
                search: "",
                categoryIds: undefined,
                categoryId: undefined,
                payerId: hidePayerFilter ? filter.payerId : undefined,
                isShared: undefined,
                startMonth: undefined,
                endMonth: undefined,
                month: undefined,
                tags: undefined,
                tag: undefined,
            });
        }
    };

    // Newest-first (or no explicit sort) is the default order
    const isSortActive = Boolean(
        sortBy && !(sortBy === "date" && sortOrder === "desc"),
    );

    const hasCustomMonthRange = Boolean(
        (startMonth && startMonth !== currentMonth) ||
        (endMonth && endMonth !== currentMonth) ||
        (startMonth && !endMonth) ||
        (!startMonth && endMonth),
    );

    // Calculate active filter count for the badge
    const activeFilterCount = useMemo(() => {
        let count = 0;
        if (filter.search?.trim()) count++;
        if (selectedCategoryIds.length > 0) count++;
        if (selectedTags.length > 0) count++;
        if (!hidePayerFilter && filter.payerId) count++;
        if (filter.isShared !== undefined) count++;
        if (hasCustomMonthRange) count++;
        return count;
    }, [
        filter.search,
        filter.payerId,
        filter.isShared,
        selectedCategoryIds.length,
        selectedTags.length,
        hasCustomMonthRange,
        hidePayerFilter,
    ]);

    const hasActiveFilters = Boolean(
        filter.search ||
        selectedCategoryIds.length > 0 ||
        selectedTags.length > 0 ||
        (!hidePayerFilter && filter.payerId) ||
        filter.isShared !== undefined ||
        hasCustomMonthRange,
    );

    const showClearAll =
        hasActiveFilters || isSortActive || searchText.trim().length > 0;

    // Active filter chips
    const activeChips = useMemo(() => {
        const chips: Array<{
            id: string;
            label: string;
            onRemove: () => void;
        }> = [];

        if (filter.search?.trim()) {
            chips.push({
                id: "search",
                label: `"${filter.search.trim()}"`,
                onRemove: handleClearSearch,
            });
        }

        for (const categoryId of selectedCategoryIds) {
            const cat = categories.find((c) => c.id === categoryId);
            chips.push({
                id: `category-${categoryId}`,
                label: cat ? cat.name : "Category",
                onRemove: () =>
                    handleCategoryChange(
                        selectedCategoryIds.filter((id) => id !== categoryId),
                    ),
            });
        }

        if (!hidePayerFilter && filter.payerId) {
            const mem = members.find((m) => m.id === filter.payerId);
            chips.push({
                id: "payer",
                label: mem ? mem.display_name : "Payer",
                onRemove: () =>
                    onFilterChange({ ...filter, payerId: undefined }),
            });
        }

        if (filter.isShared !== undefined) {
            chips.push({
                id: "shared",
                label: filter.isShared ? "Shared (50/50)" : "Personal",
                onRemove: () =>
                    onFilterChange({ ...filter, isShared: undefined }),
            });
        }

        if (hasCustomMonthRange) {
            const monthLabel =
                startMonth && endMonth
                    ? startMonth === endMonth
                        ? formatShortMonth(startMonth)
                        : `${formatShortMonth(startMonth)} – ${formatShortMonth(endMonth)}`
                    : startMonth
                      ? `From ${formatShortMonth(startMonth)}`
                      : `Up to ${formatShortMonth(endMonth!)}`;
            chips.push({
                id: "month",
                label: monthLabel,
                onRemove: () =>
                    onFilterChange({
                        ...filter,
                        startMonth: undefined,
                        endMonth: undefined,
                        month: undefined,
                    }),
            });
        }

        for (const tag of selectedTags) {
            chips.push({
                id: `tag-${tag}`,
                label: `#${tag}`,
                onRemove: () =>
                    handleTagsChange(selectedTags.filter((t) => t !== tag)),
            });
        }

        // Non-default sort, so "Clear all" shows everything it resets
        if (isSortActive) {
            const sortLabel = SORT_OPTIONS.find(
                (o) => o.value === `${sortBy}-${sortOrder}`,
            )?.label;
            chips.push({
                id: "sort",
                label: `Sort: ${sortLabel ?? "Custom"}`,
                onRemove: () => {
                    if (onSortReset) onSortReset();
                    else onSortChange?.("date", "desc");
                },
            });
        }

        return chips;
    }, [
        filter,
        selectedCategoryIds,
        handleCategoryChange,
        selectedTags,
        handleTagsChange,
        hasCustomMonthRange,
        startMonth,
        endMonth,
        categories,
        members,
        onFilterChange,
        handleClearSearch,
        isSortActive,
        sortBy,
        sortOrder,
        onSortReset,
        onSortChange,
        hidePayerFilter,
    ]);

    const containerStyle = embeddedInCard
        ? `w-full min-w-0 transition-colors ${className}`
        : `w-full min-w-0 overflow-hidden rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-4 shadow-cute-sm transition-colors ${className}`;

    return (
        <div className={containerStyle}>
            <div className="space-y-2.5">
                {/* Row 1: Search Input (full width on mobile, flex-1 beside Sort on desktop) */}
                <div className="flex items-center gap-2">
                    {/* Search Input */}
                    <div className="min-w-0 flex-1">
                        <Input
                            id="filter-search"
                            type="text"
                            sizeVariant="sm"
                            className="min-h-11"
                            leftIcon={<Search className="h-4 w-4" />}
                            placeholder="Search merchant, item, note..."
                            value={searchText}
                            onChange={handleSearchChange}
                            rightElement={
                                searchText || filter.search ? (
                                    <button
                                        type="button"
                                        aria-label="Dismiss search"
                                        onClick={handleClearSearch}
                                        className="relative flex h-5 w-5 items-center justify-center rounded-full after:absolute after:-inset-3 after:content-[''] bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-(--text-muted) hover:text-(--text-ink) text-xs font-bold cursor-pointer transition-colors"
                                    >
                                        <X className="h-3 w-3 stroke-3" />
                                    </button>
                                ) : undefined
                            }
                        />
                    </div>

                    {/* Desktop Sort Dropdown */}
                    <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                        <ArrowUpDown className="h-3.5 w-3.5 text-(--text-muted) shrink-0" />
                        <Select
                            aria-label="Sort ledger"
                            value={
                                sortBy ? `${sortBy}-${sortOrder || "desc"}` : ""
                            }
                            onValueChange={handleSortValueChange}
                            placeholder="Default order"
                            clearable
                            sizeVariant="sm"
                            className="min-h-11"
                            containerClassName="w-48"
                            options={sortOptions}
                        />
                    </div>
                </div>

                {/* Mobile Row 2: Filter Drawer Toggle Button & Quick Sort Selector */}
                <div className="sm:hidden flex items-center gap-2">
                    <button
                        type="button"
                        aria-expanded={isMobileFilterOpen}
                        aria-label="Toggle filters"
                        onClick={() => setIsMobileFilterOpen((prev) => !prev)}
                        className={`flex-1 inline-flex items-center justify-between gap-1.5 min-h-11 rounded-xl border-2 border-(--border-ink) px-3 text-base sm:text-xs font-bold transition-press cursor-pointer active:translate-x-0.5 active:translate-y-0.5 ${
                            activeFilterCount > 0
                                ? "bg-(--pastel-lilac-light) text-(--text-ink) shadow-cute-sm"
                                : "bg-(--bg-canvas) text-(--text-ink) hover:bg-(--pastel-butter-light)"
                        }`}
                    >
                        <div className="flex items-center gap-1.5">
                            <Filter
                                className="h-3.5 w-3.5 text-purple-700 dark:text-purple-300"
                                strokeWidth={2.5}
                            />
                            <span>Filters</span>
                            {activeFilterCount > 0 && (
                                <span className="flex h-4.5 min-w-4.5 px-1 items-center justify-center rounded-full bg-(--pastel-lilac) border border-(--border-ink) text-2xs font-black text-(--text-on-pastel)">
                                    {activeFilterCount}
                                </span>
                            )}
                        </div>
                        {isMobileFilterOpen ? (
                            <ChevronUp
                                className="h-4 w-4 text-(--text-muted)"
                                strokeWidth={2.5}
                            />
                        ) : (
                            <ChevronDown
                                className="h-4 w-4 text-(--text-muted)"
                                strokeWidth={2.5}
                            />
                        )}
                    </button>

                    <div className="min-w-0 flex-1">
                        <Select
                            aria-label="Sort ledger"
                            value={
                                sortBy ? `${sortBy}-${sortOrder || "desc"}` : ""
                            }
                            onValueChange={handleSortValueChange}
                            placeholder="Sort"
                            clearable
                            sizeVariant="sm"
                            className="min-h-11"
                            containerClassName="w-full"
                            options={sortOptions}
                        />
                    </div>
                </div>

                {/* Filter Controls (Collapsible drawer on mobile, always visible grid on desktop) */}
                <div
                    className={`${isMobileFilterOpen ? "block" : "hidden sm:block"} pt-2.5 border-t border-(--border-subtle)`}
                >
                    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                        {/* Category Select */}
                        <div className="min-w-0">
                            <MultiSelect
                                id="filter-category"
                                label="Category"
                                value={selectedCategoryIds}
                                onValueChange={handleCategoryChange}
                                options={categoryOptions}
                                placeholder="All Categories"
                                sizeVariant="sm"
                            />
                        </div>

                        {/* Tags MultiSelect */}
                        {tagOptions.length > 0 && (
                            <div className="min-w-0">
                                <MultiSelect
                                    id="filter-tags"
                                    label="Tags"
                                    value={selectedTags}
                                    onValueChange={handleTagsChange}
                                    options={tagOptions}
                                    placeholder="All Tags"
                                    sizeVariant="sm"
                                />
                            </div>
                        )}

                        {/* Payer Select */}
                        {showPayerFilter && (
                            <div className="min-w-0">
                                <Select
                                    id="filter-payer"
                                    label="Payer"
                                    value={filter.payerId || ""}
                                    onValueChange={handlePayerChange}
                                    options={payerOptions}
                                    placeholder="All Payers"
                                    clearable
                                    sizeVariant="sm"
                                />
                            </div>
                        )}

                        {/* Shared Split Select */}
                        <div className="min-w-0">
                            <Select
                                id="filter-shared"
                                label="Type / Split"
                                value={
                                    filter.isShared === undefined
                                        ? "all"
                                        : filter.isShared
                                          ? "shared"
                                          : "personal"
                                }
                                onValueChange={handleSharedChange}
                                options={SHARED_OPTIONS}
                                sizeVariant="sm"
                            />
                        </div>

                        {/* Start Month Select */}
                        <div className="min-w-0">
                            <Select
                                id="filter-start-month"
                                label="From"
                                value={startMonth || ""}
                                onValueChange={handleStartMonthChange}
                                options={monthOptions}
                                placeholder="Any"
                                clearable
                                sizeVariant="sm"
                            />
                        </div>

                        {/* End Month Select */}
                        <div className="min-w-0">
                            <Select
                                id="filter-end-month"
                                label="To"
                                value={endMonth || ""}
                                onValueChange={handleEndMonthChange}
                                options={monthOptions}
                                placeholder="Any"
                                clearable
                                sizeVariant="sm"
                            />
                        </div>
                    </div>
                </div>

                {/* Active Filter Chips Strip */}
                {showClearAll && (
                    <div className="pt-2 border-t border-(--border-subtle) flex flex-wrap items-center gap-1.5">
                        {activeChips.length > 0 && (
                            <span className="text-[11px] font-bold uppercase tracking-wider text-(--text-muted) mr-0.5">
                                Active:
                            </span>
                        )}
                        {activeChips.map((chip) => (
                            <span
                                key={chip.id}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-(--pastel-lilac-light) text-(--text-ink) border border-(--border-ink) shadow-cute-sm"
                            >
                                <span>{chip.label}</span>
                                <button
                                    type="button"
                                    aria-label={`Remove filter ${chip.label}`}
                                    onClick={chip.onRemove}
                                    className="text-(--text-ink) hover:text-rose-600 text-sm font-black cursor-pointer leading-none ml-0.5"
                                >
                                    ×
                                </button>
                            </span>
                        ))}
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleResetClick}
                            aria-label="Clear all filters and sort"
                            className="ml-auto min-h-11"
                        >
                            Clear all
                        </Button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default ExpenseFilterBar;
