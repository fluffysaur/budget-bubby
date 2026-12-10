/**
 * BudgetEditorModal Component
 * Two-tab modal for editing a household member's budget & household categories:
 * - Allocations (default): unit toggle (% or S$), grouped category rows with
 *   sliders, inline Category Add/Edit/Delete & Preset Restore, 100% validation
 * - Income: Gross Salary, CPF Employee Rate and the read-only income waterfall
 * - Member chips (Combined perspective only) with a discard-changes guard
 */

import { useState, useEffect, useMemo, useRef, useId } from "react";
import {
    CheckCircle2,
    AlertCircle,
    Save,
    RotateCcw,
    Plus,
    Scale,
    Check,
    Sliders,
} from "lucide-react";
import {
    financeService,
    isMockModeActive,
} from "../../services/financeService";
import {
    useUpdateBaseProfileMutation,
    useUpdateMonthlyBudgetMutation,
} from "../../hooks/finance/budget";
import {
    useAddCategoryMutation,
    useUpdateCategoryMutation,
    useDeleteCategoryMutation,
} from "../../hooks/finance/categories";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { Alert } from "../ui/Alert";
import { Input } from "../ui/Input";
import { ConfirmModal } from "../ui/ConfirmModal";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { StackedBar, type StackedBarSegment } from "../ui/StackedBar";
import { AllocationRow, BufferRow } from "./AllocationRow";
import { IncomeTab } from "./IncomeTab";
import { MemberChips } from "./MemberChips";
import { CategoryModeToggle } from "../categories/CategoryModeToggle";
import { feedback } from "../../lib/delight/feedback";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import {
    calculateCPFAndNetPay,
    calculateDisposableBudget,
    calculateMemberRecurringDeductions,
    dollarToPercentage,
    parseAllocationInput,
    isSpendableCategory,
    isBufferCategory,
    computeBufferRemainder,
    autoBalanceAllocations,
    filterCategoriesForMember,
} from "../../lib/financialFormulas";
import { isValidUuid } from "../../lib/uuid";
import { getCurrentMonth } from "../../lib/dateUtils";
import { PRESET_COLORS, PRESET_ICONS } from "../../lib/categoryPresets";
import { checkContainerDirty } from "../../lib/domUtils";
import {
    getStoredAllocationUnit,
    setStoredAllocationUnit,
    type AllocationUnit,
} from "../../lib/allocationUnitPref";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    CategoryGroup,
    HouseholdMember,
    RecurringItem,
} from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import {
    allocationTotalSchema,
    budgetCategoryNameSchema,
    budgetEditorSchema,
} from "../../lib/schemas/budget";
import { firstIssue } from "../../lib/schemas/issues";
import { useFieldErrors } from "../../hooks/useFieldErrors";

export interface BudgetEditorModalProps {
    isOpen: boolean;
    onClose: () => void;
    profile: BaseBudgetProfile;
    allocations: BaseProfileAllocation[];
    categories?: Category[];
    members?: HouseholdMember[];
    recurringItems?: RecurringItem[];
    initialTaxes?: number;
    initialInsurance?: number;
    monthlyBudgetId?: string;
    selectedMonth?: string;
    onSaveSuccess?: () => void;
    onManageCategories?: () => void;
    onCategoriesChanged?: () => void | Promise<void>;
    onSelectMember?: (memberId: string) => void;
    onManageRecurring?: () => void;
    /** Show the member chips (Combined perspective). Off by default. */
    showMemberSwitcher?: boolean;
    className?: string;
}

type EditorTab = "allocations" | "income";

const UNIT_TABS = [
    { id: "percent", label: "%" },
    { id: "dollar", label: "S$" },
] as const;

function ErrorDot() {
    return (
        <span
            role="img"
            aria-label="Has errors"
            className="block h-2 w-2 rounded-full bg-(--tone-over)"
        />
    );
}

// "totalPercentage" has no field of its own (it spans the allocation rows),
// so it shows in the Alert.
const INLINE_FIELDS = ["grossSalary", "cpfRate"] as const;

export function BudgetEditorModal({
    isOpen,
    onClose,
    profile,
    allocations,
    categories: propCategories,
    members = [],
    recurringItems,
    initialTaxes = 0,
    initialInsurance = 0,
    monthlyBudgetId,
    selectedMonth,
    onSaveSuccess,
    onManageCategories,
    onCategoriesChanged,
    onSelectMember,
    onManageRecurring,
    showMemberSwitcher = false,
    className = "",
}: BudgetEditorModalProps) {
    const addCategoryMutation = useAddCategoryMutation();
    const updateCategoryMutation = useUpdateCategoryMutation();
    const deleteCategoryMutation = useDeleteCategoryMutation();
    const updateBaseProfileMutation = useUpdateBaseProfileMutation();
    const updateMonthlyBudgetMutation = useUpdateMonthlyBudgetMutation();

    const isMock = isMockModeActive();
    const { categories: mockCategories } = useLazyMockDefaults(
        isMock && !propCategories,
    );
    const categories = useMemo(
        () => propCategories ?? (isMock ? mockCategories : []),
        [propCategories, isMock, mockCategories],
    );
    const scopedCategories = useMemo(
        () => filterCategoriesForMember(categories, profile?.owner_id),
        [categories, profile?.owner_id],
    );
    const titleId = useId();

    // Local categories list synced with prop
    const [localCategories, setLocalCategories] =
        useState<Category[]>(scopedCategories);

    // Form State (stored as strings to allow typing decimals and erasing to empty "")
    const [grossSalary, setGrossSalary] = useState<string>(
        String(profile?.gross_salary ?? 5000),
    );
    const [cpfRate, setCpfRate] = useState<string>(
        String(
            profile?.cpf_employee_rate != null
                ? parseFloat((profile.cpf_employee_rate * 100).toFixed(4))
                : 20,
        ),
    );

    // Compute effective Monthly Taxes and Insurance strictly derived from recurring items
    const { effectiveTaxes, effectiveInsurance } = useMemo(() => {
        if (recurringItems !== undefined && recurringItems.length > 0) {
            const { taxesMonthly, insuranceMonthly } =
                calculateMemberRecurringDeductions(
                    recurringItems,
                    profile?.owner_id,
                    selectedMonth || getCurrentMonth(),
                );
            return {
                effectiveTaxes: taxesMonthly,
                effectiveInsurance: insuranceMonthly,
            };
        }
        return {
            effectiveTaxes: Number(initialTaxes) || 0,
            effectiveInsurance: Number(initialInsurance) || 0,
        };
    }, [
        recurringItems,
        profile?.owner_id,
        selectedMonth,
        initialTaxes,
        initialInsurance,
    ]);

    // Category percentages mapped by categoryId: string (e.g. "15", "6.9633", "")
    // Raw inputs; Buffer is derived below, so its entry here is ignored.
    const [percentageInputs, setCategoryPercentages] = useState<
        Record<string, string>
    >({});
    // Explicit dollar amounts when set via $ (e.g. "300") so they stay fixed across disposable pool updates
    const [categoryDollarOverrides, setCategoryDollarOverrides] = useState<
        Record<string, string>
    >({});
    // Raw inputs while typing with $ prefix
    const [rawPercentText, setRawPercentText] = useState<
        Record<string, string>
    >({});
    // Locked category state for auto-balancing
    const [lockedCategories, setLockedCategories] = useState<
        Record<string, boolean>
    >({});
    // Buffer is the dynamic remainder: 100% minus every other allocation.
    const bufferCategoryId = useMemo(
        () => localCategories.find((c) => isBufferCategory(c))?.id ?? null,
        [localCategories],
    );
    const categoryPercentages = useMemo(() => {
        if (!bufferCategoryId) return percentageInputs;
        const others = localCategories
            .filter((c) => c.id !== bufferCategoryId)
            .map((c) => parseFloat(percentageInputs[c.id] || "0") || 0);
        return {
            ...percentageInputs,
            [bufferCategoryId]: String(computeBufferRemainder(others)),
        };
    }, [bufferCategoryId, localCategories, percentageInputs]);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<EditorTab>("allocations");
    const [unit, setUnit] = useState<AllocationUnit>(getStoredAllocationUnit);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;
    const [catNameError, setCatNameError] = useState<string | null>(null);
    const [focusRequest, setFocusRequest] = useState<{
        id: string;
        n: number;
    } | null>(null);
    const [pendingMemberId, setPendingMemberId] = useState<string | null>(null);
    const formRef = useRef<HTMLFormElement | null>(null);

    // Track previous open state and profile owner to prevent unwanted resets while typing
    const prevIsOpenRef = useRef(false);
    const prevProfileIdRef = useRef<string | null>(null);

    // Inline category form state
    const [catFormMode, setCatFormMode] = useState<"create" | "edit" | null>(
        null,
    );
    const [editingCat, setEditingCat] = useState<Category | null>(null);
    const [catName, setCatName] = useState<string>("");
    const [catGroup, setCatGroup] = useState<CategoryGroup>("spendable");
    // Until the user picks a mode, a new category follows its name (e.g. Allowance -> Set aside).
    const [catGroupTouched, setCatGroupTouched] = useState(false);
    const [catColor, setCatColor] = useState<string>(PRESET_COLORS[0]);
    const [catIcon, setCatIcon] = useState<string>("tag");
    const [isCatSaving, setIsCatSaving] = useState<boolean>(false);
    const [deletingCatId, setDeletingCatId] = useState<string | null>(null);

    // Synchronize initial state ONLY when modal opens or when profile/member changes
    useEffect(() => {
        const isJustOpening = isOpen && !prevIsOpenRef.current;
        const isProfileChanged =
            profile && profile.id !== prevProfileIdRef.current;

        if (isJustOpening || isProfileChanged) {
            setLocalCategories(scopedCategories);
            if (profile) {
                setGrossSalary(String(profile.gross_salary));
                setCpfRate(
                    String(
                        parseFloat(
                            (profile.cpf_employee_rate * 100).toFixed(4),
                        ),
                    ),
                );
            }

            const pctMap: Record<string, string> = {};
            for (const cat of scopedCategories) {
                const existing = allocations.find(
                    (a) => a.category_id === cat.id,
                );
                pctMap[cat.id] = existing
                    ? String(
                          parseFloat(
                              (existing.target_percentage * 100).toFixed(4),
                          ),
                      )
                    : "0";
            }
            setCategoryPercentages(pctMap);
            setCategoryDollarOverrides({});
            setRawPercentText({});
            setLockedCategories({});
            setCatFormMode(null);
            setEditingCat(null);
            setDeletingCatId(null);
            setErrorMessage(null);
            resetErrors();
            setCatNameError(null);
            if (isJustOpening) setActiveTab("allocations");

            prevProfileIdRef.current = profile?.id ?? null;
        }

        prevIsOpenRef.current = isOpen;
    }, [isOpen, profile, allocations, scopedCategories, resetErrors]);

    // Live disposable pool calculation based on current form inputs and recurring item deductions
    const currentDisposablePool = useMemo(() => {
        const gross = Math.max(0, parseFloat(grossSalary) || 0);
        const rate = (parseFloat(cpfRate) || 0) / 100;
        const net = calculateCPFAndNetPay(gross, rate).takeHomePay;
        return calculateDisposableBudget(
            net,
            effectiveTaxes,
            effectiveInsurance,
        );
    }, [grossSalary, cpfRate, effectiveTaxes, effectiveInsurance]);

    // When disposable pool changes, automatically keep fixed dollar categories synchronized
    useEffect(() => {
        if (currentDisposablePool <= 0) return;
        setCategoryPercentages((prev) => {
            let hasChanged = false;
            const updated = { ...prev };
            for (const [catId, dollarStr] of Object.entries(
                categoryDollarOverrides,
            )) {
                const dollarNum = parseFloat(dollarStr);
                if (!isNaN(dollarNum) && dollarNum > 0) {
                    const nextPct = String(
                        dollarToPercentage(dollarNum, currentDisposablePool),
                    );
                    if (updated[catId] !== nextPct) {
                        updated[catId] = nextPct;
                        hasChanged = true;
                    }
                }
            }
            return hasChanged ? updated : prev;
        });
    }, [currentDisposablePool, categoryDollarOverrides]);

    const toggleCategoryLock = (categoryId: string) => {
        setLockedCategories((prev) => ({
            ...prev,
            [categoryId]: !prev[categoryId],
        }));
    };

    const handleAutoBalance = () => {
        const result = autoBalanceAllocations<string>(
            localCategories.map((c) => c.id),
            categoryPercentages,
            // Buffer is derived, so hold it fixed while the rest rebalance.
            bufferCategoryId
                ? { ...lockedCategories, [bufferCategoryId]: true }
                : lockedCategories,
            true,
        );

        if (result.error) {
            setErrorMessage(result.error);
            return;
        }

        // Clear dollar override on auto-balance for unlocked cats
        setCategoryDollarOverrides((prev) => {
            const next = { ...prev };
            localCategories.forEach((c) => {
                if (!lockedCategories[c.id]) {
                    delete next[c.id];
                }
            });
            return next;
        });

        setCategoryPercentages(result.updatedPercentages);
        setErrorMessage(null);
    };

    // Move focus to a field once its tab is visible
    useEffect(() => {
        if (!focusRequest) return;
        document.getElementById(focusRequest.id)?.focus();
    }, [focusRequest]);

    // Handle ESC key to close
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && isOpen) {
                if (pendingMemberId) {
                    // ConfirmModal owns Escape while it is open
                    return;
                }
                if (catFormMode) {
                    setCatFormMode(null);
                } else if (deletingCatId) {
                    setDeletingCatId(null);
                } else {
                    onClose();
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, catFormMode, deletingCatId, pendingMemberId, onClose]);

    // Calculate sum of percentages across active localCategories
    const totalPercentage = useMemo(() => {
        const sum = localCategories.reduce((acc, cat) => {
            const raw = categoryPercentages[cat.id];
            const parsed =
                raw === undefined || raw === "" ? 0 : parseFloat(raw);
            return acc + (isNaN(parsed) ? 0 : parsed);
        }, 0);
        return Math.round(sum * 1000) / 1000;
    }, [localCategories, categoryPercentages]);

    const isValidTotal =
        allocationTotalSchema.safeParse(totalPercentage).success;

    // Handle editing directly in S$/mo box
    const handleDollarChange = (categoryId: string, rawDollarVal: string) => {
        if (categoryId === bufferCategoryId) return;
        setCategoryDollarOverrides((prev) => ({
            ...prev,
            [categoryId]: rawDollarVal,
        }));
        setRawPercentText((prev) => {
            const next = { ...prev };
            delete next[categoryId];
            return next;
        });

        const parsedDollar = parseFloat(rawDollarVal);
        const safeDollar = isNaN(parsedDollar) ? 0 : Math.max(0, parsedDollar);
        const nextPct = dollarToPercentage(safeDollar, currentDisposablePool);

        setCategoryPercentages((prev) => ({
            ...prev,
            [categoryId]: String(nextPct),
        }));

        // Auto-lock category when a dollar target is entered so auto-balance preserves it
        setLockedCategories((prev) => ({
            ...prev,
            [categoryId]: true,
        }));
    };

    // Handle editing in % box (with smart "$" detection)
    const handlePercentageChange = (
        categoryId: string,
        rawVal: string,
        isFocused = false,
    ) => {
        if (categoryId === bufferCategoryId) return;
        const parsed = parseAllocationInput(rawVal, currentDisposablePool);

        if (parsed.isDollar) {
            // Keep raw text while focused with $ so keystrokes aren't hijacked
            if (isFocused) {
                setRawPercentText((prev) => ({
                    ...prev,
                    [categoryId]: rawVal,
                }));
            } else {
                setRawPercentText((prev) => {
                    const next = { ...prev };
                    delete next[categoryId];
                    return next;
                });
            }

            if (parsed.dollarAmount !== undefined) {
                setCategoryDollarOverrides((prev) => ({
                    ...prev,
                    [categoryId]: String(parsed.dollarAmount),
                }));
            }

            setCategoryPercentages((prev) => ({
                ...prev,
                [categoryId]: String(parsed.percentage),
            }));

            // Auto-lock when dollar amount is specified
            setLockedCategories((prev) => ({
                ...prev,
                [categoryId]: true,
            }));
        } else {
            if (isFocused) {
                setRawPercentText((prev) => ({
                    ...prev,
                    [categoryId]: rawVal,
                }));
            } else {
                setRawPercentText((prev) => {
                    const next = { ...prev };
                    delete next[categoryId];
                    return next;
                });
            }
            setCategoryDollarOverrides((prev) => {
                const next = { ...prev };
                delete next[categoryId];
                return next;
            });
            setCategoryPercentages((prev) => ({
                ...prev,
                [categoryId]: rawVal,
            }));
        }
    };

    const handlePercentBlur = (categoryId: string) => {
        setRawPercentText((prev) => {
            const next = { ...prev };
            delete next[categoryId];
            return next;
        });
    };

    const handleReset = () => {
        if (profile) {
            setGrossSalary(String(profile.gross_salary));
            setCpfRate(
                String(
                    parseFloat((profile.cpf_employee_rate * 100).toFixed(4)),
                ),
            );
        }
        const pctMap: Record<string, string> = {};
        for (const cat of localCategories) {
            const existing = allocations.find((a) => a.category_id === cat.id);
            pctMap[cat.id] = existing
                ? String(
                      parseFloat((existing.target_percentage * 100).toFixed(4)),
                  )
                : "0";
        }
        setCategoryPercentages(pctMap);
        setCategoryDollarOverrides({});
        setRawPercentText({});
        setLockedCategories({});
        setErrorMessage(null);
    };

    // Inline category CRUD handlers
    const refreshCategoriesFromService = async () => {
        const refreshed = await financeService.getCategories();
        const scoped = filterCategoriesForMember(
            refreshed || [],
            profile?.owner_id,
        );
        if (scoped.length > 0) {
            setLocalCategories(scoped);
            setCategoryPercentages((prev) => {
                const next: Record<string, string> = {};
                for (const c of scoped) {
                    next[c.id] = prev[c.id] ?? "0";
                }
                return next;
            });
        } else {
            setLocalCategories([]);
        }
        await onCategoriesChanged?.();
    };

    const handleOpenCreateCategory = () => {
        if (onManageCategories && !onCategoriesChanged) {
            onManageCategories();
            return;
        }
        setEditingCat(null);
        setCatName("");
        setCatGroup("spendable");
        setCatGroupTouched(false);
        setCatColor(PRESET_COLORS[0]);
        setCatIcon("tag");
        setErrorMessage(null);
        setCatNameError(null);
        setCatFormMode("create");
    };

    const handleOpenEditCategory = (cat: Category) => {
        setEditingCat(cat);
        setCatName(cat.name);
        setCatGroupTouched(true);
        setCatGroup(
            cat.group ||
                (isSpendableCategory(cat) ? "spendable" : "allocation"),
        );
        setCatColor(cat.color || PRESET_COLORS[0]);
        setCatIcon(cat.icon || "tag");
        setErrorMessage(null);
        setCatNameError(null);
        setCatFormMode("edit");
    };

    const effectiveCatGroup: CategoryGroup = catGroupTouched
        ? catGroup
        : isSpendableCategory(catName)
          ? "spendable"
          : "allocation";

    const handleSaveCategoryInline = async () => {
        const nameCheck = budgetCategoryNameSchema.safeParse(catName);
        if (!nameCheck.success) {
            setCatNameError(firstIssue(nameCheck.error));
            return;
        }
        try {
            setIsCatSaving(true);
            setErrorMessage(null);
            setCatNameError(null);
            if (catFormMode === "create") {
                const created = await addCategoryMutation.mutateAsync({
                    name: catName.trim(),
                    color: catColor,
                    icon: catIcon,
                    group: effectiveCatGroup,
                });
                setLocalCategories((prev) => [...prev, created]);
                setCategoryPercentages((prev) => ({
                    ...prev,
                    [created.id]: "0",
                }));
            } else if (catFormMode === "edit" && editingCat) {
                await updateCategoryMutation.mutateAsync({
                    id: editingCat.id,
                    updates: {
                        name: catName.trim(),
                        color: catColor,
                        icon: catIcon,
                        group: effectiveCatGroup,
                    },
                });
            }
            setCatFormMode(null);
            setEditingCat(null);
            await refreshCategoriesFromService();
            feedback.routine("save");
        } catch (err: unknown) {
            console.error("Failed to save category:", err);
            setErrorMessage(
                err instanceof Error ? err.message : "Failed to save category.",
            );
        } finally {
            setIsCatSaving(false);
        }
    };

    const handleDeleteCategoryInline = async (catId: string) => {
        try {
            setIsCatSaving(true);
            setErrorMessage(null);
            await deleteCategoryMutation.mutateAsync(catId);
            setDeletingCatId(null);
            await refreshCategoriesFromService();
            feedback.routine("delete");
        } catch (err: unknown) {
            console.error("Failed to delete category:", err);
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to delete category.",
            );
        } finally {
            setIsCatSaving(false);
        }
    };

    const handleRestorePresetsInline = async () => {
        try {
            setIsCatSaving(true);
            setErrorMessage(null);
            await financeService.seedDefaultCategories();
            await refreshCategoriesFromService();
        } catch (err: unknown) {
            console.error("Failed to restore preset categories:", err);
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to restore presets.",
            );
        } finally {
            setIsCatSaving(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const parsed = budgetEditorSchema.safeParse({
            totalPercentage,
            grossSalary,
            cpfRate,
        });
        if (!parsed.success) {
            const firstKey = parsed.error.issues[0]?.path[0];
            if (firstKey === "totalPercentage") {
                setActiveTab("allocations");
            } else {
                // The field lives on the Income tab: jump there and focus it
                setActiveTab("income");
                setFocusRequest({
                    id:
                        firstKey === "cpfRate"
                            ? "cpf-rate-input"
                            : "gross-salary-input",
                    n: Date.now(),
                });
            }
            fieldErrors.report(parsed.error);
            return;
        }
        resetErrors();
        const parsedGross = parsed.data.grossSalary;

        const parsedCpf = (parseFloat(cpfRate) || 0) / 100;
        const parsedTaxes = effectiveTaxes;
        const parsedInsurance = effectiveInsurance;

        try {
            setIsSubmitting(true);
            setErrorMessage(null);

            const updatedProfile: BaseBudgetProfile = {
                ...profile,
                gross_salary: parsedGross,
                cpf_employee_rate: parsedCpf,
                updated_at: new Date().toISOString(),
            };

            const updatedAllocations: BaseProfileAllocation[] =
                localCategories.map((cat) => {
                    const existing = allocations.find(
                        (a) => a.category_id === cat.id,
                    );
                    const targetPct =
                        (parseFloat(categoryPercentages[cat.id] || "0") || 0) /
                        100;
                    let allocId: string;
                    if (existing?.id && isValidUuid(existing.id)) {
                        allocId = existing.id;
                    } else if (
                        typeof crypto !== "undefined" &&
                        crypto.randomUUID
                    ) {
                        allocId = crypto.randomUUID();
                    } else {
                        allocId = existing
                            ? existing.id
                            : `alloc-${profile.id}-${cat.id}`;
                    }
                    return {
                        id: allocId,
                        profile_id: profile.id,
                        category_id: cat.id,
                        target_percentage: targetPct,
                    };
                });

            await updateBaseProfileMutation.mutateAsync({
                profile: updatedProfile,
                allocations: updatedAllocations,
            });

            const cpfDeduction = calculateCPFAndNetPay(
                parsedGross,
                parsedCpf,
            ).cpfDeduction;

            const currentMonth = getCurrentMonth();
            const isTargetMonthPast = selectedMonth
                ? selectedMonth < currentMonth
                : false;

            if (!isTargetMonthPast) {
                let targetBudgetId = monthlyBudgetId;
                if (!targetBudgetId && selectedMonth) {
                    try {
                        const monthDetail =
                            await financeService.getMonthlyBudget(
                                selectedMonth,
                                profile.owner_id,
                            );
                        targetBudgetId = monthDetail?.budget?.id;
                    } catch {
                        // ignore if lookup fails
                    }
                }

                const isValidTarget =
                    targetBudgetId &&
                    (isMockModeActive()
                        ? targetBudgetId.length > 0
                        : isValidUuid(targetBudgetId));

                if (targetBudgetId && isValidTarget) {
                    await updateMonthlyBudgetMutation.mutateAsync({
                        id: targetBudgetId,
                        gross_salary: parsedGross,
                        cpf_deduction: cpfDeduction,
                        taxes_deduction: parsedTaxes,
                        insurance_deduction: parsedInsurance,
                    });
                }
            }

            feedback.routine("save");
            onSaveSuccess?.();
            onClose();
        } catch (err: unknown) {
            console.error("Failed to update base profile:", err);
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to update base profile.",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUnitChange = (next: AllocationUnit) => {
        setUnit(next);
        setStoredAllocationUnit(next);
    };

    const isFormDirty = () => {
        if (!profile) return false;
        const sameNumber = (a: string, b: number) =>
            Math.abs((parseFloat(a) || 0) - b) < 0.0001;
        if (!sameNumber(grossSalary, profile.gross_salary)) return true;
        if (
            !sameNumber(
                cpfRate,
                parseFloat((profile.cpf_employee_rate * 100).toFixed(4)),
            )
        ) {
            return true;
        }
        for (const cat of localCategories) {
            if (cat.id === bufferCategoryId) continue;
            const existing = allocations.find((a) => a.category_id === cat.id);
            const initial = existing
                ? parseFloat((existing.target_percentage * 100).toFixed(4))
                : 0;
            if (!sameNumber(categoryPercentages[cat.id] ?? "0", initial)) {
                return true;
            }
        }
        return checkContainerDirty(formRef.current);
    };

    const handleSelectMember = (memberId: string) => {
        if (memberId === profile?.owner_id) return;
        if (isFormDirty()) {
            setPendingMemberId(memberId);
            return;
        }
        onSelectMember?.(memberId);
    };

    const handleConfirmDiscard = () => {
        // The inputs are reused for the next member, so drop their edit flags
        formRef.current
            ?.querySelectorAll<HTMLElement>("[data-user-modified]")
            .forEach((el) => delete el.dataset.userModified);
        if (pendingMemberId) onSelectMember?.(pendingMemberId);
        setPendingMemberId(null);
    };

    if (!isOpen) return null;

    const profileMember = members?.find((m) => m.id === profile.owner_id);
    const showChips = showMemberSwitcher && members.length > 1;
    const parsedGrossNow = parseFloat(grossSalary);
    const incomeHasError = Boolean(errors.grossSalary || errors.cpfRate);
    const allocationsHaveError = !isValidTotal;
    const grossNow = Math.max(0, parsedGrossNow || 0);
    const cpfDeductionNow = calculateCPFAndNetPay(
        grossNow,
        (parseFloat(cpfRate) || 0) / 100,
    ).cpfDeduction;

    const pctOf = (cat: Category): number => {
        const raw = categoryPercentages[cat.id];
        return raw === undefined || raw === "" ? 0 : parseFloat(raw) || 0;
    };
    const dollarOf = (pct: number): number =>
        Math.round(currentDisposablePool * (pct / 100) * 100) / 100;

    const bufferCategory = bufferCategoryId
        ? (localCategories.find((c) => c.id === bufferCategoryId) ?? null)
        : null;
    const rowCategories = localCategories.filter(
        (c) => c.id !== bufferCategoryId,
    );
    const spendableCats = rowCategories.filter((c) => isSpendableCategory(c));
    const setAsideCats = rowCategories.filter((c) => !isSpendableCategory(c));
    const subtotal = (cats: Category[]) =>
        parseFloat(cats.reduce((acc, c) => acc + pctOf(c), 0).toFixed(2));

    const splitSegments: StackedBarSegment[] = localCategories
        .filter((c) => pctOf(c) > 0)
        .map((c) => ({
            id: c.id,
            label: c.name,
            value: pctOf(c),
            fill: c.color,
        }));

    const renderRows = (cats: Category[]) =>
        cats.map((cat) => (
            <AllocationRow
                key={cat.id}
                category={cat}
                unit={unit}
                percent={pctOf(cat)}
                percentValue={categoryPercentages[cat.id]}
                dollarEquivalent={dollarOf(pctOf(cat))}
                dollarOverride={categoryDollarOverrides[cat.id]}
                rawPercentText={rawPercentText[cat.id]}
                isLocked={Boolean(lockedCategories[cat.id])}
                isDeleting={deletingCatId === cat.id}
                isBusy={isCatSaving}
                onToggleLock={toggleCategoryLock}
                onPercentChange={handlePercentageChange}
                onPercentBlur={handlePercentBlur}
                onDollarChange={handleDollarChange}
                onEdit={handleOpenEditCategory}
                onRequestDelete={setDeletingCatId}
                onConfirmDelete={handleDeleteCategoryInline}
                onCancelDelete={() => setDeletingCatId(null)}
            />
        ));

    const renderGroup = (label: string, cats: Category[]) =>
        cats.length > 0 && (
            <section
                key={label}
                aria-label={label}
                data-testid={`group-${label.toLowerCase().replace(/\s+/g, "-")}`}
            >
                <div className="flex min-h-8 items-center justify-between gap-2 border-b border-(--border-subtle) bg-(--bg-cream) px-3 py-1">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                        {label}
                    </h4>
                    <span
                        data-testid={`subtotal-${label.toLowerCase().replace(/\s+/g, "-")}`}
                        className="text-xs font-bold text-(--text-ink) tabular-nums"
                    >
                        {subtotal(cats)}%
                    </span>
                </div>
                <div className="divide-y divide-(--border-subtle)">
                    {renderRows(cats)}
                </div>
            </section>
        );

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-xl">
            <div
                className={`flex flex-col min-h-0 flex-1 overflow-hidden ${className}`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header: member name as subtitle (chips below in Combined view) */}
                <ModalHeader
                    id={titleId}
                    title="Edit Budget"
                    subtitle={
                        !showChips && profileMember
                            ? profileMember.display_name
                            : undefined
                    }
                    icon={<Sliders className="h-4.5 w-4.5" strokeWidth={2.5} />}
                    iconBgColor="bg-(--pastel-lilac-light)"
                    onClose={onClose}
                />

                {showChips && (
                    <MemberChips
                        members={members}
                        selectedId={profile.owner_id}
                        onSelect={handleSelectMember}
                    />
                )}

                <div className="shrink-0 px-4 pb-1 pt-3 sm:px-5">
                    <SegmentedTabs<EditorTab>
                        ariaLabel="Budget sections"
                        accent="lilac"
                        size="sm"
                        tabs={[
                            {
                                id: "allocations",
                                label: "Allocations",
                                badge: allocationsHaveError ? (
                                    <ErrorDot />
                                ) : undefined,
                            },
                            {
                                id: "income",
                                label: "Income",
                                badge: incomeHasError ? (
                                    <ErrorDot />
                                ) : undefined,
                            },
                        ]}
                        activeTab={activeTab}
                        onChange={setActiveTab}
                    />
                </div>

                {/* Scrollable Form Body */}
                <form
                    ref={formRef}
                    onSubmit={handleSubmit}
                    noValidate
                    className="flex flex-col min-h-0 flex-1 overflow-hidden"
                >
                    <ModalBody className="p-4 sm:p-5 space-y-4 bg-(--bg-card)">
                        {(errorMessage ?? fieldErrors.formError) && (
                            <Alert variant="danger">
                                {errorMessage ?? fieldErrors.formError}
                            </Alert>
                        )}

                        {/* Income tab (kept mounted so form state and focus survive tab switches) */}
                        <div
                            role="tabpanel"
                            aria-label="Income"
                            hidden={activeTab !== "income"}
                        >
                            <IncomeTab
                                grossSalary={grossSalary}
                                cpfRate={cpfRate}
                                onGrossChange={(v) => {
                                    setGrossSalary(v);
                                    clearErrors("grossSalary");
                                }}
                                onCpfRateChange={(v) => {
                                    setCpfRate(v);
                                    clearErrors("cpfRate");
                                }}
                                grossError={errors.grossSalary}
                                cpfRateError={errors.cpfRate}
                                gross={grossNow}
                                cpfDeduction={cpfDeductionNow}
                                taxes={effectiveTaxes}
                                insurance={effectiveInsurance}
                                disposable={currentDisposablePool}
                                onManageRecurring={() => {
                                    onClose();
                                    onManageRecurring?.();
                                }}
                            />
                        </div>

                        {/* Allocations tab */}
                        <div
                            role="tabpanel"
                            aria-label="Allocations"
                            hidden={activeTab !== "allocations"}
                            className="space-y-3"
                        >
                            <div className="space-y-1.5">
                                <p className="text-xs font-bold text-(--text-muted)">
                                    Disposable:{" "}
                                    <span className="text-(--text-ink)">
                                        <CurrencyText
                                            amount={currentDisposablePool}
                                            size="inline"
                                        />
                                        /mo
                                    </span>
                                </p>
                                <StackedBar
                                    size="xs"
                                    segments={splitSegments}
                                    total={Math.max(100, totalPercentage)}
                                    ariaLabel="Allocation split"
                                />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="shrink-0">
                                    <SegmentedTabs<AllocationUnit>
                                        ariaLabel="Allocation unit"
                                        accent="butter"
                                        size="sm"
                                        tabs={[...UNIT_TABS]}
                                        activeTab={unit}
                                        onChange={handleUnitChange}
                                    />
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="butter"
                                        size="sm"
                                        onClick={handleAutoBalance}
                                        title="Auto-adjust unlocked categories to 100%"
                                        leftIcon={
                                            <Scale className="h-3.5 w-3.5" />
                                        }
                                    >
                                        Auto-Balance
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={handleOpenCreateCategory}
                                        aria-label="Add category"
                                        leftIcon={
                                            <Plus className="h-3.5 w-3.5" />
                                        }
                                    >
                                        Add
                                    </Button>
                                </div>
                            </div>

                            {/* Inline Add / Edit Category Drawer */}
                            {catFormMode && (
                                <div className="rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-3.5 space-y-3 shadow-cute-sm animate-enter">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="min-w-0 flex-1 text-xs font-bold text-(--text-ink)">
                                            {catFormMode === "create"
                                                ? "New Category"
                                                : `Edit Category: ${editingCat?.name}`}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setCatFormMode(null)}
                                            className="relative after:absolute after:-inset-2.5 after:content-[''] text-xs font-bold text-(--text-muted) hover:text-(--text-ink) cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <Input
                                            label="Category Name"
                                            sizeVariant="sm"
                                            type="text"
                                            value={catName}
                                            onChange={(e) => {
                                                setCatName(e.target.value);
                                                setCatNameError(null);
                                            }}
                                            error={catNameError ?? undefined}
                                            placeholder="e.g. Groceries, Pet, Gym"
                                        />

                                        <CategoryModeToggle
                                            value={effectiveCatGroup}
                                            onChange={(g) => {
                                                setCatGroup(g);
                                                setCatGroupTouched(true);
                                            }}
                                        />
                                    </div>

                                    {/* Color & Icon Compact Row */}
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            {PRESET_COLORS.map((c) => (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    onClick={() =>
                                                        setCatColor(c)
                                                    }
                                                    aria-label={`Colour ${c}`}
                                                    aria-pressed={catColor === c}
                                                    className="relative h-5 w-5 rounded-full after:absolute after:-inset-3 after:content-[''] border-2 border-(--border-ink) flex items-center justify-center transition-transform cursor-pointer"
                                                    style={{
                                                        backgroundColor: c,
                                                        transform:
                                                            catColor === c
                                                                ? "scale(1.15)"
                                                                : "scale(1)",
                                                    }}
                                                >
                                                    {catColor === c && (
                                                        <Check className="h-3 w-3 text-white stroke-3" />
                                                    )}
                                                </button>
                                            ))}
                                        </div>

                                        <div className="flex items-center gap-1 flex-wrap">
                                            {PRESET_ICONS.slice(0, 8).map(
                                                (item) => {
                                                    const IconComp = item.Icon;
                                                    const isSelected =
                                                        catIcon === item.id;
                                                    return (
                                                        <button
                                                            key={item.id}
                                                            type="button"
                                                            onClick={() =>
                                                                setCatIcon(
                                                                    item.id,
                                                                )
                                                            }
                                                            aria-label={
                                                                item.label
                                                            }
                                                            aria-pressed={
                                                                isSelected
                                                            }
                                                            title={item.label}
                                                            className={`relative p-1.5 rounded-lg after:absolute after:-inset-2.5 after:content-[''] border-2 border-(--border-ink) transition-press cursor-pointer ${
                                                                isSelected
                                                                    ? "bg-(--pastel-mint) text-(--text-on-pastel) shadow-cute-sm"
                                                                    : "bg-(--bg-canvas) text-(--text-muted) hover:text-(--text-ink)"
                                                            }`}
                                                        >
                                                            <IconComp className="h-3.5 w-3.5" />
                                                        </button>
                                                    );
                                                },
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                        {catFormMode === "create" ? (
                                            <button
                                                type="button"
                                                onClick={
                                                    handleRestorePresetsInline
                                                }
                                                disabled={isCatSaving}
                                                className="relative after:absolute after:-inset-2.5 after:content-[''] inline-flex items-center gap-1 text-xs font-bold text-(--text-muted) hover:text-(--text-ink) hover:underline transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                                <span>Restore presets</span>
                                            </button>
                                        ) : (
                                            <span />
                                        )}
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={handleSaveCategoryInline}
                                            disabled={isCatSaving}
                                            leftIcon={
                                                <Check className="h-3.5 w-3.5" />
                                            }
                                        >
                                            {catFormMode === "create"
                                                ? "Create Category"
                                                : "Update Category"}
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {localCategories.length === 0 ? (
                                <div className="rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) py-6 text-center">
                                    <h4 className="text-sm font-bold text-(--text-ink) mb-1">
                                        No Categories
                                    </h4>
                                    <p className="text-xs text-(--text-muted) mb-3">
                                        Add a category to allocate your budget.
                                    </p>
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            onClick={handleRestorePresetsInline}
                                            disabled={isCatSaving}
                                            leftIcon={
                                                <RotateCcw className="h-3.5 w-3.5" />
                                            }
                                        >
                                            Use Presets
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={handleOpenCreateCategory}
                                            leftIcon={
                                                <Plus className="h-3.5 w-3.5" />
                                            }
                                        >
                                            Add Category
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <div
                                    data-testid="allocation-list"
                                    className="divide-y divide-(--border-subtle) overflow-hidden rounded-2xl border-2 border-(--border-ink) bg-(--bg-card)"
                                >
                                    {renderGroup("Spendable", spendableCats)}
                                    {renderGroup("Set Aside", setAsideCats)}
                                    {bufferCategory && (
                                        <BufferRow
                                            category={bufferCategory}
                                            unit={unit}
                                            percent={pctOf(bufferCategory)}
                                            dollarEquivalent={dollarOf(
                                                pctOf(bufferCategory),
                                            )}
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                    </ModalBody>

                    {/* Footer Actions with Sticky Total % */}
                    <ModalFooter className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
                            {/* Sticky Total Percentage Indicator */}
                            <div
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border-2 border-(--border-ink) shadow-cute-sm ${
                                    isValidTotal
                                        ? "bg-(--pastel-mint) text-(--text-on-pastel)"
                                        : "bg-(--pastel-coral-light) text-(--text-ink)"
                                }`}
                            >
                                {isValidTotal ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                                ) : (
                                    <AlertCircle className="h-3.5 w-3.5 text-rose-700" />
                                )}
                                <span>Total: {totalPercentage}%</span>
                            </div>

                            <Button
                                variant="ghost"
                                size="sm"
                                type="button"
                                onClick={handleReset}
                                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                            >
                                Reset
                            </Button>
                        </div>

                        <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                            <Button
                                variant="secondary"
                                type="button"
                                onClick={onClose}
                                className="flex-1 sm:flex-none"
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="primary"
                                type="submit"
                                disabled={!isValidTotal || isSubmitting}
                                isLoading={isSubmitting}
                                leftIcon={<Save className="h-3.5 w-3.5" />}
                                className="flex-1 sm:flex-none"
                            >
                                {isSubmitting ? "Saving..." : "Save"}
                            </Button>
                        </div>
                    </ModalFooter>
                </form>
            </div>

            <ConfirmModal
                isOpen={pendingMemberId !== null}
                onClose={() => setPendingMemberId(null)}
                onConfirm={handleConfirmDiscard}
                title="Discard changes?"
                confirmLabel="Discard"
                cancelLabel="Keep Editing"
                variant="warning"
            >
                Unsaved edits will be lost when you switch member.
            </ConfirmModal>
        </AnimatedModal>
    );
}

export default BudgetEditorModal;
