/**
 * BudgetPage Component
 * Integrated Monthly Budget Tracking & Base Profile Management
 * Coordinates:
 * - Selected month navigation ('YYYY-MM')
 * - Active perspective (Combined Household vs each member)
 * - Left to Spend, with one bar for Spend, Set aside and Savings
 * - Spend categories (incl. Buffer) as rows; tapping one opens its details
 *   and amount
 * - Set-aside items as tiles, by person in Combined: an open one opens Add
 *   Expense for what remains, a done one its expenses
 * - Insights: Surplus, Savings and Income Flow, each opening a sheet
 * - Bonus income shown outside category caps (logged in Plan › Bonus)
 * - Base profile editor modal
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Pencil, Tag } from "lucide-react";
import { useHousehold } from "../context/HouseholdContext";
import {
    PageHeader,
    Button,
    BudgetContentSkeleton,
    EmptyStateCard,
    QueryErrorAlert,
    Alert,
} from "../components/ui";
import {
    useBaseProfilesQuery,
    useBaseAllocationsQuery,
    useRecurringItemsQuery,
    useBudgetDetailQuery,
} from "../hooks/finance/budget";
import { useCategoriesQuery } from "../hooks/finance/categories";
import { useDailyCheckinsQuery } from "../hooks/finance/cards";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { financeService } from "../services/financeService";
import { formatShortMonth, getCurrentMonth } from "../lib/dateUtils";
import { toSgtDateString } from "../lib/bubby/dates";
import { countConsecutiveLoggedDays } from "../lib/honestLog";
import { useFollowCurrentMonth } from "../hooks/useCurrentMonth";
import { usePhoneLayout } from "../hooks/usePhoneLayout";
import { isValidUuid } from "../lib/uuid";
import {
    isSavingsCategory,
    isSpendableCategory,
} from "../lib/financialFormulas";
import { useLazyMockDefaults } from "../hooks/useLazyMockDefaults";
import { MonthPicker } from "../components/budget/MonthPicker";
import { BudgetHero } from "../components/budget/BudgetHero";
import { BudgetInsights } from "../components/budget/BudgetInsights";
import { BudgetWaterfall } from "../components/budget/BudgetWaterfall";
import { CategoriesHeader } from "../components/budget/CategoriesHeader";
import { AllocationSheet } from "../components/budget/AllocationSheet";
import { CategoryProgressList } from "../components/budget/CategoryProgressList";
import { BudgetEditorModal } from "../components/budget/BudgetEditorModal";
import { CategoryLimitToastHost } from "../components/budget/CategoryLimitToast";
import { SetAsideSection } from "../components/budget/SetAsideSection";
import { SavingsBreakdownCard } from "../components/budget/SavingsBreakdownCard";
import { CumulativeSurplusCard } from "../components/budget/CumulativeSurplusCard";
import { UncategorizedRecurringRow } from "../components/budget/UncategorizedRecurringRow";
import type { BaseBudgetProfile, DailyCheckin } from "../types/finance";
import { prefersReducedMotion } from "../lib/motion";
import { openSetAside } from "../lib/openSetAside";
import { sectionPagePath } from "../lib/sectionPaths";
import { getSetAsideGroups } from "../lib/setAside";
import { StickerIcon } from "../components/ui/stickers/StickerIcon";

const EMPTY_CHECKINS: DailyCheckin[] = [];

export interface BudgetPageProps {
    className?: string;
    embedded?: boolean;
    onNavigateTab?: (tab: string) => void;
    selectedMonth?: string;
    onChangeMonth?: (month: string) => void;
    isActive?: boolean;
    /** Spend's slot beside the tabs; when embedded, actions render there. */
    actionsSlot?: HTMLElement | null;
    /** Brings Set aside into view; a new object does it again. */
    setAsideLink?: object | null;
    /** Phones: the month pill, shown beside the hero's figure. */
    monthControl?: ReactNode;
}

export function BudgetPage({
    className = "",
    embedded = false,
    onNavigateTab,
    selectedMonth: controlledMonth,
    onChangeMonth,
    isActive = true,
    actionsSlot = null,
    setAsideLink = null,
    monthControl = null,
}: BudgetPageProps) {
    const isPhone = usePhoneLayout();
    const {
        perspective,
        activeMember,
        currentMember,
        members,
        overview,
        isMockMode,
    } = useHousehold();
    const { invalidateBudget, invalidateCategories } = useInvalidateFinance();

    // State (supports controlled shared month from SpendPage)
    const [uncontrolledMonth, setUncontrolledMonth] =
        useState<string>(getCurrentMonth);
    useFollowCurrentMonth(
        controlledMonth === undefined ? uncontrolledMonth : undefined,
        setUncontrolledMonth,
    );
    const selectedMonth = controlledMonth ?? uncontrolledMonth;
    const setSelectedMonth = onChangeMonth ?? setUncontrolledMonth;

    // Cached Metadata Queries
    const { data: categoriesData } = useCategoriesQuery();
    const { data: baseProfilesData } = useBaseProfilesQuery();
    const { data: baseAllocationsData } = useBaseAllocationsQuery();
    const { data: recurringItemsData } = useRecurringItemsQuery();
    const { data: checkinsData } = useDailyCheckinsQuery();
    const checkins = checkinsData ?? EMPTY_CHECKINS;

    const needsMockFallback =
        isMockMode &&
        (!(categoriesData && categoriesData.length > 0) ||
            !(baseProfilesData && baseProfilesData.length > 0) ||
            !(baseAllocationsData && baseAllocationsData.length > 0));
    const {
        categories: mockCategories,
        baseProfiles: mockBaseProfiles,
        baseAllocations: mockBaseAllocations,
    } = useLazyMockDefaults(needsMockFallback);

    const categories = useMemo(() => {
        if (categoriesData && categoriesData.length > 0) return categoriesData;
        return isMockMode ? mockCategories : [];
    }, [categoriesData, isMockMode, mockCategories]);

    const baseProfiles = useMemo(() => {
        if (baseProfilesData && baseProfilesData.length > 0)
            return baseProfilesData;
        return isMockMode ? mockBaseProfiles : [];
    }, [baseProfilesData, isMockMode, mockBaseProfiles]);

    const baseAllocations = useMemo(() => {
        if (baseAllocationsData && baseAllocationsData.length > 0)
            return baseAllocationsData;
        return isMockMode ? mockBaseAllocations : [];
    }, [baseAllocationsData, isMockMode, mockBaseAllocations]);

    // Modal State
    const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
    const [editingProfileMemberId, setEditingProfileMemberId] = useState<
        string | null
    >(null);
    // The category stays set while the sheet animates out; n remounts it fresh
    const [sheet, setSheet] = useState<{
        categoryId: string;
        isOpen: boolean;
        n: number;
    } | null>(null);
    const [isSeedingPresets, setIsSeedingPresets] = useState<boolean>(false);
    const [presetsError, setPresetsError] = useState<string | null>(null);

    // Determine perspective display name

    // Combined household budget in the Combined view, otherwise the member's budget
    const memberIds = useMemo(() => members.map((m) => m.id), [members]);
    const {
        data: budgetDetailData,
        isLoading: budgetLoading,
        isPlaceholderData: budgetPlaceholder,
        isError: budgetError,
        error: budgetErrorObj,
        refetch: refetchBudget,
    } = useBudgetDetailQuery(
        selectedMonth,
        perspective,
        activeMember?.id,
        memberIds,
    );

    const budgetDetail = budgetDetailData ?? null;
    const isLoading = budgetLoading && !budgetDetailData;

    // Handle opening editor
    const handleOpenEditor = (memberId?: string) => {
        const targetId =
            memberId || activeMember?.id || currentMember?.id || null;
        setEditingProfileMemberId(targetId);
        setIsEditorOpen(true);
    };

    const handleOpenCategory = (categoryId: string) =>
        setSheet((prev) => ({
            categoryId,
            isOpen: true,
            n: (prev?.n ?? 0) + 1,
        }));
    const sheetMembers = useMemo(() => {
        if (perspective === "household") return members;
        const member = activeMember ?? currentMember;
        return member ? [member] : [];
    }, [perspective, members, activeMember, currentMember]);

    // One id per member without a saved profile, so a refetch can't reset the editor
    const [newProfileIds] = useState(() => new Map<string, string>());

    // Find profile to edit
    const activeProfile = useMemo((): BaseBudgetProfile => {
        const targetMember =
            (editingProfileMemberId
                ? members.find((m) => m.id === editingProfileMemberId)
                : activeMember) || currentMember;
        const targetId = targetMember?.id || "";
        const targetHouseholdId =
            targetMember?.household_id || overview?.household?.id || "";

        const found = baseProfiles.find((p) => p.owner_id === targetId);
        if (found) return found;

        if (isMockMode) {
            const mockFound =
                mockBaseProfiles.find((p) => p.owner_id === targetId) ||
                mockBaseProfiles[0];
            if (mockFound) return mockFound;
        }

        // Default clean profile for this real member and household (no mock IDs in live mode)
        let newId = newProfileIds.get(targetId);
        if (!newId) {
            newId =
                typeof crypto !== "undefined" && crypto.randomUUID
                    ? crypto.randomUUID()
                    : "";
            newProfileIds.set(targetId, newId);
        }
        return {
            id: newId,
            household_id: targetHouseholdId,
            owner_id: targetId,
            gross_salary: 5000,
            cpf_employee_rate: 0.2,
            tithing_enabled: true,
            updated_at: new Date().toISOString(),
        };
    }, [
        baseProfiles,
        editingProfileMemberId,
        activeMember,
        currentMember,
        members,
        overview,
        isMockMode,
        mockBaseProfiles,
        newProfileIds,
    ]);

    const activeAllocations = useMemo(() => {
        if (!activeProfile?.id) return [];
        const existing = baseAllocations.filter(
            (a) => a.profile_id === activeProfile.id,
        );
        if (existing.length > 0) return existing;

        // If new profile with no allocations yet, provide standard default percentage split
        const defaultPcts: Record<string, number> = {
            food: 0.15,
            lifestyle: 0.15,
            transport: 0.05,
            investments: 0.35,
            savings: 0.15,
            tithing: 0.1,
            buffer: 0.05,
        };

        return categories.map((cat) => {
            const key = cat.name.toLowerCase();
            const pct = defaultPcts[key] ?? 0;
            return {
                id:
                    typeof crypto !== "undefined" && crypto.randomUUID
                        ? crypto.randomUUID()
                        : `alloc-${cat.id}`,
                profile_id: activeProfile.id,
                category_id: cat.id,
                target_percentage: pct,
            };
        });
    }, [baseAllocations, activeProfile, categories]);

    const handleProfileSaved = async () => {
        invalidateBudget();
    };

    const handleCategoriesChanged = async () => {
        invalidateCategories();
    };

    const handleSeedPresets = async () => {
        if (isSeedingPresets) return;
        try {
            setIsSeedingPresets(true);
            setPresetsError(null);
            await financeService.seedDefaultCategories();
            await handleCategoriesChanged();
        } catch (err: unknown) {
            console.error("Failed to seed default categories:", err);
            setPresetsError(
                err instanceof Error && err.message
                    ? err.message
                    : "Failed to restore preset categories.",
            );
        } finally {
            setIsSeedingPresets(false);
        }
    };

    // Split categories into Spendable (Food, Lifestyle, Transport, Buffer) vs Wealth/Fixed Allocations (Investments, Savings, Tithing)
    const { spendableCats, savingsCats } = useMemo(() => {
        const all = budgetDetail?.categories || [];
        const spendable = all.filter((c) => isSpendableCategory(c.category));
        const savings = all.filter(
            (c) =>
                !isSpendableCategory(c.category) &&
                isSavingsCategory(c.category),
        );
        return { spendableCats: spendable, savingsCats: savings };
    }, [budgetDetail]);

    const openPath = (path: string) =>
        onNavigateTab ? onNavigateTab(path) : window.location.assign(path);
    const isPlanReadOnly =
        selectedMonth < getCurrentMonth() ||
        Boolean(budgetDetail?.budget.is_locked);
    const handleViewBonus = () => openPath(sectionPagePath("plan", "bonus"));

    const setAsideGroups = useMemo(
        () => (budgetDetail ? getSetAsideGroups(budgetDetail) : []),
        [budgetDetail],
    );

    // Opened from the nudge: bring the section into view once it has loaded
    // (on phones it sits below the Spend rows)
    const setAsideRef = useRef<HTMLDivElement>(null);
    const handledLinkRef = useRef<object | null>(null);
    const isBudgetReady = Boolean(budgetDetail) && !budgetPlaceholder;
    useEffect(() => {
        if (!setAsideLink || !isActive || !isBudgetReady) return;
        if (handledLinkRef.current === setAsideLink) return;
        const timer = setTimeout(() => {
            handledLinkRef.current = setAsideLink;
            setAsideRef.current?.scrollIntoView?.({
                behavior: prefersReducedMotion() ? "auto" : "smooth",
                block: "start",
            });
        }, 100);
        return () => clearTimeout(timer);
    }, [setAsideLink, isActive, isBudgetReady]);

    const spendableAllocated =
        budgetDetail?.spendableAllocated ??
        spendableCats.reduce((s, c) => s + c.allocated_amount, 0);
    const spendableSpent =
        budgetDetail?.spendableSpent ??
        spendableCats.reduce((s, c) => s + (c.actualSpent || 0), 0);
    const spendableRemaining =
        budgetDetail?.spendableRemaining ?? spendableAllocated - spendableSpent;
    const baseSavings = savingsCats.reduce((s, c) => s + c.allocated_amount, 0);
    // Everything budgeted that is neither spending nor savings
    const setAsideTotal = (budgetDetail?.categories ?? [])
        .filter(
            (c) =>
                !isSpendableCategory(c.category) &&
                !isSavingsCategory(c.category),
        )
        .reduce((s, c) => s + c.allocated_amount, 0);
    const logStreak = useMemo(
        () =>
            countConsecutiveLoggedDays(
                checkins,
                activeMember?.id ?? currentMember?.id,
                toSgtDateString(),
            ),
        [checkins, activeMember?.id, currentMember?.id],
    );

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
            {/* Top Header Section */}
            {!embedded ? (
                <PageHeader
                    title="Budget"
                    actions={
                        <div
                            className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto"
                            data-testid="budget-header-actions"
                        >
                            <div className="w-full sm:w-auto">
                                <MonthPicker
                                    selectedMonth={selectedMonth}
                                    onChangeMonth={setSelectedMonth}
                                />
                            </div>

                            <Button
                                variant="secondary"
                                size="lg"
                                leftIcon={
                                    <Pencil
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                                onClick={() => handleOpenEditor()}
                                className="w-full sm:w-auto shrink-0 justify-center"
                            >
                                Edit Budget
                            </Button>
                        </div>
                    }
                />
            ) : (
                isActive &&
                !isPhone &&
                renderEmbeddedActions(
                    <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={
                            <Pencil
                                className="h-3.5 w-3.5"
                                strokeWidth={2.5}
                            />
                        }
                        onClick={() => handleOpenEditor()}
                        className="shrink-0 justify-center"
                    >
                        Edit Budget
                    </Button>,
                )
            )}

            {/* Budget Query Error Banner */}
            {budgetError && (
                <QueryErrorAlert
                    error={budgetErrorObj}
                    onRetry={() => void refetchBudget()}
                />
            )}

            {(!budgetError || Boolean(budgetDetailData)) && (
                <>
                    {/* Over-cap toast and warning sound on expense logging */}
                    {isActive && (
                        <CategoryLimitToastHost
                            categories={budgetDetail?.categories || []}
                        />
                    )}

                    {/* High-Level Budget Hero Card */}
                    <div
                        className={
                            budgetPlaceholder
                                ? "space-y-5 opacity-60 transition-opacity"
                                : "space-y-5 transition-opacity"
                        }
                    >
                        <BudgetHero
                            aside={monthControl}
                            action={
                                embedded && isPhone ? (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        aria-label="Edit Budget"
                                        leftIcon={<Pencil strokeWidth={2.5} />}
                                        onClick={() => handleOpenEditor()}
                                    >
                                        Edit
                                    </Button>
                                ) : undefined
                            }
                            loading={isLoading}
                            allocated={spendableAllocated}
                            spent={spendableSpent}
                            remaining={spendableRemaining}
                            setAside={setAsideTotal}
                            savings={baseSavings}
                            logStreak={logStreak}
                        />

                        {/* Loading Indicator */}
                        {isLoading ? (
                            <BudgetContentSkeleton />
                        ) : (
                            <>
                                {presetsError && (
                                    <Alert
                                        variant="danger"
                                        title="Couldn't restore presets"
                                        onClose={() => setPresetsError(null)}
                                    >
                                        {presetsError}
                                    </Alert>
                                )}

                                {categories.length === 0 ? (
                                    <EmptyStateCard
                                        illustration={
                                            <StickerIcon
                                                icon={Tag}
                                                className="h-14 w-14"
                                            />
                                        }
                                        title="No Categories"
                                        description="Add categories or restore presets to start tracking."
                                        action={
                                            <div className="flex items-center justify-center gap-2.5">
                                                <Button
                                                    variant="primary"
                                                    size="md"
                                                    onClick={() =>
                                                        handleOpenEditor()
                                                    }
                                                >
                                                    Add Category
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    isLoading={isSeedingPresets}
                                                    onClick={handleSeedPresets}
                                                >
                                                    Presets
                                                </Button>
                                            </div>
                                        }
                                    />
                                ) : (
                                    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                                        {(spendableCats.length > 0 ||
                                            setAsideGroups.length === 0) && (
                                            <section className="min-w-0 space-y-3">
                                                <CategoriesHeader
                                                    title="Spend"
                                                    allocated={
                                                        spendableAllocated
                                                    }
                                                />
                                                <CategoryProgressList
                                                    categories={spendableCats}
                                                    onCategoryClick={
                                                        handleOpenCategory
                                                    }
                                                />
                                            </section>
                                        )}
                                        <div
                                            ref={setAsideRef}
                                            className="min-w-0 scroll-mt-20"
                                        >
                                            <SetAsideSection
                                                // Switching view swaps the groups without animating
                                                key={
                                                    budgetDetail?.budget
                                                        .owner_id
                                                }
                                                groups={setAsideGroups}
                                                members={members}
                                                byPerson={
                                                    perspective ===
                                                        "household" &&
                                                    members.length > 1
                                                }
                                                onSelect={(item, ownerId) => {
                                                    if (!budgetDetail) return;
                                                    // The budget on screen can lag the picked month
                                                    openSetAside({
                                                        item,
                                                        ownerId,
                                                        month: budgetDetail
                                                            .budget.month,
                                                        readOnly:
                                                            isPlanReadOnly,
                                                    });
                                                }}
                                                onAdd={() => handleOpenEditor()}
                                            />
                                        </div>
                                    </div>
                                )}

                                <UncategorizedRecurringRow
                                    amount={
                                        budgetDetail?.uncategorizedRecurringSpent ??
                                        0
                                    }
                                    items={
                                        budgetDetail?.uncategorizedRecurringItems
                                    }
                                />

                                <BudgetInsights
                                    monthLabel={formatShortMonth(selectedMonth)}
                                    surplus={
                                        <CumulativeSurplusCard
                                            selectedMonth={selectedMonth}
                                            memberId={
                                                perspective !== "household" &&
                                                activeMember
                                                    ? activeMember.id
                                                    : undefined
                                            }
                                            perspective={perspective}
                                        />
                                    }
                                    savings={
                                        savingsCats.length > 0 && (
                                            <SavingsBreakdownCard
                                                baseSavings={baseSavings}
                                                spendableAllocated={
                                                    spendableAllocated
                                                }
                                                spendableSpent={spendableSpent}
                                            />
                                        )
                                    }
                                    incomeFlow={
                                        <BudgetWaterfall
                                            budget={budgetDetail?.budget}
                                            categories={
                                                budgetDetail?.categories
                                            }
                                            bonusSummary={
                                                budgetDetail?.bonusSummary
                                            }
                                            onEditProfile={() =>
                                                handleOpenEditor()
                                            }
                                            onViewBonus={handleViewBonus}
                                        />
                                    }
                                />
                            </>
                        )}
                    </div>
                </>
            )}

            {sheet && (
                <AllocationSheet
                    key={sheet.n}
                    isOpen={sheet.isOpen}
                    onClose={() =>
                        setSheet((prev) => prev && { ...prev, isOpen: false })
                    }
                    categoryId={sheet.categoryId}
                    details={budgetDetail?.categories ?? []}
                    members={sheetMembers}
                    categories={categories}
                    profiles={baseProfiles}
                    allocations={baseAllocations}
                    recurringItems={recurringItemsData}
                    selectedMonth={selectedMonth}
                    readOnly={isPlanReadOnly}
                    onOpenEditor={handleOpenEditor}
                    onSaved={handleProfileSaved}
                />
            )}

            {/* Unified Budget & Categories Editor Modal */}
            {activeProfile && (
                <BudgetEditorModal
                    isOpen={isEditorOpen}
                    onClose={() => setIsEditorOpen(false)}
                    profile={activeProfile}
                    allocations={activeAllocations}
                    categories={categories}
                    members={members}
                    currentMemberId={currentMember?.id}
                    recurringItems={recurringItemsData || []}
                    onManageRecurring={() =>
                        openPath(sectionPagePath("plan", "recurring"))
                    }
                    initialTaxes={budgetDetail?.budget.taxes_deduction}
                    initialInsurance={budgetDetail?.budget.insurance_deduction}
                    monthlyBudgetId={
                        perspective !== "household" &&
                        budgetDetail?.budget.id &&
                        isValidUuid(budgetDetail.budget.id)
                            ? budgetDetail.budget.id
                            : undefined
                    }
                    selectedMonth={selectedMonth}
                    onSaveSuccess={handleProfileSaved}
                    onCategoriesChanged={handleCategoriesChanged}
                    showMemberSwitcher={perspective === "household"}
                    onSelectMember={(memberId) =>
                        setEditingProfileMemberId(memberId)
                    }
                />
            )}
        </div>
    );
}

export default BudgetPage;
