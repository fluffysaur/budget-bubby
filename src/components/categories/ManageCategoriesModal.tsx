/**
 * ManageCategoriesModal Component
 * Full Category Management interface:
 * - View categories categorized into Spendable vs Wealth & Allocations
 * - Add new custom category
 * - Edit category name, color, icon, and group
 * - Delete category with confirmation dialog
 * - Restore recommended preset categories
 */

import React, { useState, useEffect, useId, useMemo } from "react";
import {
    Plus,
    Pencil,
    Trash2,
    RotateCcw,
    Tag,
    Check,
    Lock,
    Unlock,
    Scale,
    Percent,
    CheckCircle2,
    AlertCircle,
    Save,
    Sliders,
} from "lucide-react";
import { financeService } from "../../services/financeService";
import { useUpdateBaseProfileMutation } from "../../hooks/finance/budget";
import {
    useAddCategoryMutation,
    useUpdateCategoryMutation,
    useDeleteCategoryMutation,
} from "../../hooks/finance/categories";
import { AnimatedModal, ModalHeader } from "../ui/AnimatedModal";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { RangeSlider } from "../ui/RangeSlider";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { Input } from "../ui/Input";
import { TruncatedText } from "../ui/TruncatedText";
import { CategoryModeToggle } from "./CategoryModeToggle";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { Alert } from "../ui/Alert";
import { ConfirmModal } from "../ui/ConfirmModal";
import { feedback } from "../../lib/delight/feedback";
import { m, AnimatePresence } from "motion/react";
import { listItem } from "../../lib/motion";
import type {
    Category,
    CategoryGroup,
    BaseBudgetProfile,
    BaseProfileAllocation,
} from "../../types/finance";
import {
    isSpendableCategory,
    calculateCPFAndNetPay,
    calculateDisposableBudget,
    dollarToPercentage,
    parseAllocationInput,
    formatAllocationPercent,
    calculateMemberRecurringDeductions,
    autoBalanceAllocations,
    filterCategoriesForMember,
} from "../../lib/financialFormulas";
import {
    PRESET_COLORS,
    PRESET_ICONS,
    getCategoryIconComponent as getIconComponent,
} from "../../lib/categoryPresets";
import { getCurrentMonth } from "../../lib/dateUtils";
import { CurrencyText } from "../ui/CurrencyText";
import { categoryFormSchema } from "../../lib/schemas/categories";
import { useFieldErrors } from "../../hooks/useFieldErrors";

export interface ManageCategoriesModalProps {
    isOpen: boolean;
    onClose: () => void;
    onCategoriesChanged?: () => void;
    className?: string;
}

const INLINE_FIELDS = ["name"] as const;

export function ManageCategoriesModal({
    isOpen,
    onClose,
    onCategoriesChanged,
    className = "",
}: ManageCategoriesModalProps) {
    const titleId = useId();
    const household = useOptionalHousehold();
    const members = useMemo(
        () => household?.members ?? [],
        [household?.members],
    );
    const activeMember = household?.activeMember ?? null;

    const addCategoryMutation = useAddCategoryMutation();
    const updateCategoryMutation = useUpdateCategoryMutation();
    const deleteCategoryMutation = useDeleteCategoryMutation();
    const updateBaseProfileMutation = useUpdateBaseProfileMutation();

    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    // Form mode: null | 'create' | 'edit'
    const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
    const [editingCategory, setEditingCategory] = useState<Category | null>(
        null,
    );

    // Form fields
    const [name, setName] = useState<string>("");
    const [group, setGroup] = useState<CategoryGroup>("spendable");
    // Until the user picks a mode, a new category follows its name (e.g. Allowance -> Set aside).
    const [groupTouched, setGroupTouched] = useState(false);
    const [color, setColor] = useState<string>("#F59E0B");
    const [icon, setIcon] = useState<string>("tag");
    const [ownerMemberId, setOwnerMemberId] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

    // Allocations & Range Sliders State
    const [activeView, setActiveView] = useState<"categories" | "allocations">(
        "categories",
    );
    const [baseProfiles, setBaseProfiles] = useState<BaseBudgetProfile[]>([]);
    const [baseAllocations, setBaseAllocations] = useState<
        BaseProfileAllocation[]
    >([]);
    const [categoryPercentages, setCategoryPercentages] = useState<
        Record<string, number>
    >({});
    const [categoryDollarOverrides, setCategoryDollarOverrides] = useState<
        Record<string, string>
    >({});
    const [rawPercentText, setRawPercentText] = useState<
        Record<string, string>
    >({});
    const [lockedCategories, setLockedCategories] = useState<
        Record<string, boolean>
    >({});
    const [disposablePool, setDisposablePool] = useState<number>(3600);

    // Deletion confirm modal
    const [deletingCategory, setDeletingCategory] = useState<Category | null>(
        null,
    );

    const loadCategories = async () => {
        try {
            setLoading(true);
            const [data, profs, allocs, recurringItems] = await Promise.all([
                financeService.getCategories(),
                financeService.getBaseProfiles(),
                financeService.getBaseAllocations(),
                financeService.getRecurringItems(),
            ]);
            setCategories(data || []);
            setBaseProfiles(profs || []);
            setBaseAllocations(allocs || []);

            const activeProf = profs && profs[0];
            if (activeProf) {
                const gross = activeProf.gross_salary || 5000;
                const cpf = calculateCPFAndNetPay(
                    gross,
                    activeProf.cpf_employee_rate ?? 0.2,
                ).cpfDeduction;
                const { taxesMonthly, insuranceMonthly } =
                    calculateMemberRecurringDeductions(
                        recurringItems || [],
                        activeProf.owner_id,
                        getCurrentMonth(),
                    );
                const disp = calculateDisposableBudget(
                    gross - cpf,
                    taxesMonthly,
                    insuranceMonthly,
                );
                setDisposablePool(disp);

                const currentAllocs = (allocs || []).filter(
                    (a) => a.profile_id === activeProf.id,
                );
                const pctMap: Record<string, number> = {};
                for (const cat of data || []) {
                    const found = currentAllocs.find(
                        (a) => a.category_id === cat.id,
                    );
                    pctMap[cat.id] = found
                        ? Math.round(found.target_percentage * 10000) / 100
                        : 0;
                }
                setCategoryPercentages(pctMap);
                setCategoryDollarOverrides({});
                setRawPercentText({});
            }
        } catch (err: unknown) {
            console.error("Failed to load categories:", err);
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to load categories.",
            );
        } finally {
            setLoading(false);
        }
    };

    const toggleCategoryLock = (categoryId: string) => {
        setLockedCategories((prev) => ({
            ...prev,
            [categoryId]: !prev[categoryId],
        }));
    };

    const handleDollarChange = (catId: string, valStr: string) => {
        setCategoryDollarOverrides((prev) => ({ ...prev, [catId]: valStr }));
        const parsedDollar = parseFloat(valStr.replace(/[^0-9.]/g, ""));
        if (!isNaN(parsedDollar) && disposablePool > 0) {
            const pct = dollarToPercentage(parsedDollar, disposablePool);
            setCategoryPercentages((prev) => ({ ...prev, [catId]: pct }));
            setRawPercentText((prev) => ({
                ...prev,
                [catId]: formatAllocationPercent(pct),
            }));
            // Automatically lock the category when setting a fixed dollar amount
            setLockedCategories((prev) => ({ ...prev, [catId]: true }));
        } else if (valStr === "") {
            setCategoryPercentages((prev) => ({ ...prev, [catId]: 0 }));
            setRawPercentText((prev) => ({ ...prev, [catId]: "0" }));
        }
    };

    const handlePercentageChange = (categoryId: string, inputVal: string) => {
        setRawPercentText((prev) => ({ ...prev, [categoryId]: inputVal }));
        const parsed = parseAllocationInput(inputVal, disposablePool);
        if (parsed.isDollar) {
            setCategoryPercentages((prev) => ({
                ...prev,
                [categoryId]: parsed.percentage,
            }));
            if (parsed.dollarAmount !== undefined) {
                setCategoryDollarOverrides((prev) => ({
                    ...prev,
                    [categoryId]: String(parsed.dollarAmount),
                }));
            }
            setLockedCategories((prev) => ({ ...prev, [categoryId]: true }));
        } else {
            setCategoryPercentages((prev) => ({
                ...prev,
                [categoryId]: parsed.percentage,
            }));
            setCategoryDollarOverrides((prev) => {
                const next = { ...prev };
                delete next[categoryId];
                return next;
            });
        }
    };

    const handlePercentBlur = (categoryId: string) => {
        const current = categoryPercentages[categoryId] ?? 0;
        setRawPercentText((prev) => ({
            ...prev,
            [categoryId]: formatAllocationPercent(current),
        }));
    };

    const totalPercentage = useMemo(() => {
        return Object.values(categoryPercentages).reduce(
            (sum, val) => sum + (Number(val) || 0),
            0,
        );
    }, [categoryPercentages]);

    const isValidTotal = Math.abs(totalPercentage - 100) < 0.001;

    const handleAutoBalance = () => {
        const result = autoBalanceAllocations<number>(
            categories.map((c) => c.id),
            categoryPercentages,
            lockedCategories,
            false,
        );

        if (result.error) {
            setErrorMessage(result.error);
            return;
        }

        setCategoryPercentages(result.updatedPercentages);
        setCategoryDollarOverrides((prev) => {
            const next = { ...prev };
            categories.forEach((c) => {
                if (!lockedCategories[c.id]) delete next[c.id];
            });
            return next;
        });
        setRawPercentText((prev) => {
            const next = { ...prev };
            categories.forEach((c) => {
                if (!lockedCategories[c.id]) delete next[c.id];
            });
            return next;
        });
        setErrorMessage(null);
    };

    const handleSaveAllocations = async () => {
        if (!isValidTotal) {
            setErrorMessage(
                `Category allocations must sum to exactly 100% (currently ${totalPercentage}%).`,
            );
            return;
        }

        const activeProf = baseProfiles[0];
        if (!activeProf) {
            setErrorMessage(
                "No active base profile found to associate allocations.",
            );
            return;
        }

        try {
            setIsSubmitting(true);
            setErrorMessage(null);
            const updatedAllocs: BaseProfileAllocation[] = categories.map(
                (cat) => {
                    const existing = baseAllocations.find(
                        (a) => a.category_id === cat.id,
                    );
                    return {
                        id:
                            existing?.id ||
                            (typeof crypto !== "undefined" && crypto.randomUUID
                                ? crypto.randomUUID()
                                : `alloc-${cat.id}`),
                        profile_id: activeProf.id,
                        category_id: cat.id,
                        target_percentage:
                            Math.round(
                                ((categoryPercentages[cat.id] || 0) / 100) *
                                    10000,
                            ) / 10000,
                    };
                },
            );
            await updateBaseProfileMutation.mutateAsync({
                profile: activeProf,
                allocations: updatedAllocs,
            });
            feedback.routine("save");
            onCategoriesChanged?.();
        } catch (err: unknown) {
            console.error("Failed to save category allocations:", err);
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to save allocations.",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            loadCategories();
            setFormMode(null);
            setEditingCategory(null);
            setDeletingCategory(null);
            setErrorMessage(null);
            resetErrors();
        }
    }, [isOpen, resetErrors]);

    // Handle ESC key
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && isOpen) {
                if (deletingCategory) {
                    setDeletingCategory(null);
                } else if (formMode) {
                    setFormMode(null);
                } else {
                    onClose();
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, formMode, deletingCategory, onClose]);

    const handleOpenCreate = () => {
        setName("");
        setGroup("spendable");
        setGroupTouched(false);
        setColor(PRESET_COLORS[0]);
        setIcon("tag");
        setOwnerMemberId(null);
        setErrorMessage(null);
        resetErrors();
        setFormMode("create");
    };

    const handleOpenEdit = (cat: Category) => {
        setEditingCategory(cat);
        setName(cat.name);
        setGroupTouched(true);
        setGroup(
            cat.group ||
                (isSpendableCategory(cat.name) ? "spendable" : "allocation"),
        );
        setColor(cat.color || "#64748B");
        setIcon(cat.icon || "tag");
        setOwnerMemberId(cat.member_id ?? null);
        setErrorMessage(null);
        resetErrors();
        setFormMode("edit");
    };

    const effectiveGroup: CategoryGroup = groupTouched
        ? group
        : isSpendableCategory(name)
          ? "spendable"
          : "allocation";

    const handleSubmitForm = async (e: React.FormEvent) => {
        e.preventDefault();
        const parsed = categoryFormSchema.safeParse({ name });
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();

        try {
            setIsSubmitting(true);
            setErrorMessage(null);

            if (formMode === "create") {
                await addCategoryMutation.mutateAsync({
                    name: name.trim(),
                    color,
                    icon,
                    group: effectiveGroup,
                    member_id: ownerMemberId,
                });
            } else if (formMode === "edit" && editingCategory) {
                await updateCategoryMutation.mutateAsync({
                    id: editingCategory.id,
                    updates: {
                        name: name.trim(),
                        color,
                        icon,
                        group: effectiveGroup,
                    },
                });
            }

            setFormMode(null);
            setEditingCategory(null);
            await loadCategories();
            feedback.routine("save");
            onCategoriesChanged?.();
        } catch (err: unknown) {
            console.error("Failed to save category:", err);
            setErrorMessage(
                err instanceof Error ? err.message : "Failed to save category.",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deletingCategory) return;
        try {
            setIsSubmitting(true);
            await deleteCategoryMutation.mutateAsync(deletingCategory.id);
            setDeletingCategory(null);
            await loadCategories();
            feedback.routine("delete");
            onCategoriesChanged?.();
        } catch (err: unknown) {
            console.error("Failed to delete category:", err);
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to delete category.",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRestorePresets = async () => {
        try {
            setLoading(true);
            await financeService.seedDefaultCategories();
            await loadCategories();
            onCategoriesChanged?.();
        } catch (err: unknown) {
            console.error("Failed to restore preset categories:", err);
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to restore preset categories.",
            );
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    const visibleCategories = filterCategoriesForMember(
        categories,
        activeMember?.id,
    );
    const allocationViewCategories = filterCategoriesForMember(
        categories,
        activeMember?.id ?? baseProfiles[0]?.owner_id,
    );
    const spendableCategories = visibleCategories.filter((c) =>
        isSpendableCategory(c),
    );
    const allocationCategories = visibleCategories.filter(
        (c) => !isSpendableCategory(c),
    );
    const getOwnerName = (memberId?: string | null): string | null => {
        if (!memberId) return null;
        return (
            members.find((m) => m.id === memberId)?.display_name ?? "Personal"
        );
    };

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-xl">
            <div
                className={`flex flex-col min-h-0 flex-1 overflow-hidden ${className}`}
            >
                {/* Header */}
                <ModalHeader
                    id={titleId}
                    title="Manage Categories"
                    subtitle="Caps & set-asides"
                    icon={<Tag className="h-4.5 w-4.5" strokeWidth={2.5} />}
                    iconBgColor="bg-(--pastel-lilac-light)"
                    onClose={onClose}
                />

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                    {/* View Switcher Tabs */}
                    <div className="my-3">
                        <SegmentedTabs
                            tabs={[
                                {
                                    id: "categories",
                                    label: `Categories (${categories.length})`,
                                },
                                {
                                    id: "allocations",
                                    label: "Allocations (%)",
                                    icon: <Sliders className="h-3 w-3" />,
                                },
                            ]}
                            activeTab={activeView}
                            onChange={(tabId) => {
                                setActiveView(
                                    tabId as "categories" | "allocations",
                                );
                                setFormMode(null);
                            }}
                            size="sm"
                        />
                    </div>

                    {/* Global Error Banner */}
                    {(errorMessage ?? fieldErrors.formError) && (
                        <Alert variant="danger" className="mt-2 mb-3">
                            {errorMessage ?? fieldErrors.formError}
                        </Alert>
                    )}

                    {/* Allocations View with Range Sliders, Locks & Auto-Balance */}
                    {activeView === "allocations" ? (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                                <div>
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-faint) flex items-center gap-1.5">
                                        <Percent className="h-3.5 w-3.5" />
                                        Allocations
                                    </h3>
                                    <p className="text-[11px] text-(--text-faint)">
                                        Calculated from estimated disposable
                                        pool of{" "}
                                        <CurrencyText amount={disposablePool} />
                                        /mo
                                    </p>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleAutoBalance}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 transition-colors cursor-pointer"
                                        title="Proportionally auto-adjust unlocked categories to reach 100%"
                                    >
                                        <Scale className="h-3.5 w-3.5" />
                                        <span>Auto-Balance to 100%</span>
                                    </button>

                                    <div
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                                            isValidTotal
                                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                        }`}
                                    >
                                        {isValidTotal ? (
                                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                        ) : (
                                            <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                                        )}
                                        <span>Total: {totalPercentage}%</span>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3 sm:p-4">
                                {allocationViewCategories.map((cat) => {
                                    const currentPct =
                                        categoryPercentages[cat.id] ?? 0;
                                    const isLocked = Boolean(
                                        lockedCategories[cat.id],
                                    );
                                    const dollarEquivalent =
                                        Math.round(
                                            disposablePool *
                                                ((currentPct || 0) / 100) *
                                                100,
                                        ) / 100;

                                    return (
                                        <div
                                            key={cat.id}
                                            className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs space-y-2"
                                        >
                                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            toggleCategoryLock(
                                                                cat.id,
                                                            )
                                                        }
                                                        title={
                                                            isLocked
                                                                ? `Unlock ${cat.name}`
                                                                : `Lock ${cat.name}`
                                                        }
                                                        aria-label={
                                                            isLocked
                                                                ? `Unlock category`
                                                                : `Lock category`
                                                        }
                                                        data-testid={`manage-lock-${cat.id}`}
                                                        className={`p-1.5 rounded-lg border transition-press cursor-pointer ${
                                                            isLocked
                                                                ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400"
                                                                : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-(--text-faint) hover:text-slate-600 dark:hover:text-slate-200"
                                                        }`}
                                                    >
                                                        {isLocked ? (
                                                            <Lock className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <Unlock className="h-3.5 w-3.5" />
                                                        )}
                                                    </button>

                                                    <span
                                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                                        style={{
                                                            backgroundColor:
                                                                cat.color,
                                                        }}
                                                    />
                                                    <label
                                                        htmlFor={`manage-cat-alloc-${cat.id}`}
                                                        className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate cursor-pointer"
                                                    >
                                                        {cat.name}
                                                    </label>
                                                    {isLocked && (
                                                        <span className="text-2xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.2 rounded border border-amber-200 dark:border-amber-800/60">
                                                            Locked
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2.5 shrink-0">
                                                    <div className="w-32 shrink-0">
                                                        <Input
                                                            sizeVariant="sm"
                                                            mono
                                                            leftIcon={
                                                                <span className="text-xs font-bold">
                                                                    S$
                                                                </span>
                                                            }
                                                            id={`manage-cat-dollar-input-${cat.id}`}
                                                            data-testid={`manage-cat-dollar-${cat.id}`}
                                                            type="text"
                                                            inputMode="decimal"
                                                            placeholder="0"
                                                            value={
                                                                categoryDollarOverrides[
                                                                    cat.id
                                                                ] !== undefined
                                                                    ? categoryDollarOverrides[
                                                                          cat.id
                                                                      ]
                                                                    : dollarEquivalent ===
                                                                        0
                                                                      ? ""
                                                                      : dollarEquivalent.toFixed(
                                                                            2,
                                                                        )
                                                            }
                                                            onChange={(e) =>
                                                                handleDollarChange(
                                                                    cat.id,
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            className="text-right"
                                                            title="Set fixed monthly dollar amount (auto-converts to %)"
                                                        />
                                                    </div>
                                                    <div className="w-24 shrink-0">
                                                        <Input
                                                            sizeVariant="sm"
                                                            mono
                                                            rightElement={
                                                                <span className="text-[11px] text-(--text-faint)">
                                                                    %
                                                                </span>
                                                            }
                                                            id={`manage-cat-alloc-${cat.id}`}
                                                            type="text"
                                                            inputMode="decimal"
                                                            value={
                                                                rawPercentText[
                                                                    cat.id
                                                                ] !== undefined
                                                                    ? rawPercentText[
                                                                          cat.id
                                                                      ]
                                                                    : formatAllocationPercent(
                                                                          currentPct,
                                                                      )
                                                            }
                                                            onChange={(e) =>
                                                                handlePercentageChange(
                                                                    cat.id,
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            onBlur={() =>
                                                                handlePercentBlur(
                                                                    cat.id,
                                                                )
                                                            }
                                                            className="text-right"
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="pt-0.5">
                                                <RangeSlider
                                                    min="0"
                                                    max="100"
                                                    step="1"
                                                    aria-label={`Allocation slider`}
                                                    data-testid={`manage-slider-${cat.id}`}
                                                    value={currentPct}
                                                    onValueChange={(v) =>
                                                        handlePercentageChange(
                                                            cat.id,
                                                            v,
                                                        )
                                                    }
                                                    className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-(--border-subtle)">
                                <Button
                                    variant="primary"
                                    type="button"
                                    onClick={handleSaveAllocations}
                                    disabled={!isValidTotal || isSubmitting}
                                    isLoading={isSubmitting}
                                    leftIcon={<Save className="h-3.5 w-3.5" />}
                                >
                                    {isSubmitting
                                        ? "Saving..."
                                        : "Save Allocations"}
                                </Button>
                            </div>
                        </div>
                    ) : (
                        /* Existing Categories View */
                        <>
                            {/* Form Mode (Add or Edit) */}
                            {formMode ? (
                                <form
                                    onSubmit={handleSubmitForm}
                                    noValidate
                                    className="mt-4 space-y-4"
                                >
                                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                            {formMode === "create"
                                                ? "Add New Category"
                                                : `Edit Category: ${editingCategory?.name}`}
                                        </h3>
                                        <button
                                            type="button"
                                            onClick={() => setFormMode(null)}
                                            className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                    </div>

                                    {/* Category Name */}
                                    <Input
                                        label="Category Name"
                                        type="text"
                                        required
                                        value={name}
                                        onChange={(e) => {
                                            setName(e.target.value);
                                            clearErrors("name");
                                        }}
                                        error={errors.name}
                                        placeholder="e.g. Groceries, Gym, Rent"
                                    />

                                    {/* Category Mode */}
                                    <CategoryModeToggle
                                        value={effectiveGroup}
                                        onChange={(g) => {
                                            setGroup(g);
                                            setGroupTouched(true);
                                        }}
                                    />

                                    {/* Ownership Selector (locked on edit) */}
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                            Ownership
                                        </label>
                                        {formMode === "edit" ? (
                                            <div className="flex items-center gap-2">
                                                <Badge
                                                    variant={
                                                        ownerMemberId
                                                            ? "lilac"
                                                            : "slate"
                                                    }
                                                    size="sm"
                                                >
                                                    {ownerMemberId
                                                        ? `Personal (${getOwnerName(ownerMemberId)})`
                                                        : "Shared"}
                                                </Badge>
                                                <span className="text-[11px] text-(--text-faint)">
                                                    Locked after creation
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="flex flex-wrap gap-1.5">
                                                <button
                                                    type="button"
                                                    aria-pressed={
                                                        ownerMemberId === null
                                                    }
                                                    onClick={() =>
                                                        setOwnerMemberId(null)
                                                    }
                                                    className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                                                        ownerMemberId === null
                                                            ? "border-2 border-(--border-ink) bg-(--pastel-lilac) text-(--text-on-pastel) shadow-cute-sm"
                                                            : "border border-(--border-subtle) bg-(--bg-canvas) text-(--text-muted) hover:bg-(--pastel-butter-light)"
                                                    }`}
                                                >
                                                    Shared
                                                </button>
                                                {members.map((m) => (
                                                    <button
                                                        key={m.id}
                                                        type="button"
                                                        aria-pressed={
                                                            ownerMemberId ===
                                                            m.id
                                                        }
                                                        onClick={() =>
                                                            setOwnerMemberId(
                                                                m.id,
                                                            )
                                                        }
                                                        className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                                                            ownerMemberId ===
                                                            m.id
                                                                ? "border-2 border-(--border-ink) bg-(--pastel-lilac) text-(--text-on-pastel) shadow-cute-sm"
                                                                : "border border-(--border-subtle) bg-(--bg-canvas) text-(--text-muted) hover:bg-(--pastel-butter-light)"
                                                        }`}
                                                    >
                                                        Personal (
                                                        {m.display_name})
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Color Presets */}
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                            Accent Color
                                        </label>
                                        <div className="flex flex-wrap gap-2.5 items-center">
                                            {PRESET_COLORS.map((c) => (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    onClick={() => setColor(c)}
                                                    className="relative h-7 w-7 rounded-full after:absolute after:-inset-2.5 after:content-[''] border-2 transition-transform cursor-pointer flex items-center justify-center"
                                                    style={{
                                                        backgroundColor: c,
                                                        borderColor:
                                                            color === c
                                                                ? "#ffffff"
                                                                : "transparent",
                                                        transform:
                                                            color === c
                                                                ? "scale(1.15)"
                                                                : "scale(1)",
                                                    }}
                                                >
                                                    {color === c && (
                                                        <Check className="h-3.5 w-3.5 text-white stroke-3" />
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Icon Presets */}
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                            Icon
                                        </label>
                                        <div className="grid grid-cols-7 gap-2">
                                            {PRESET_ICONS.map((item) => {
                                                const IconComp = item.Icon;
                                                const isSelected =
                                                    icon === item.id;
                                                return (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onClick={() =>
                                                            setIcon(item.id)
                                                        }
                                                        title={item.label}
                                                        className={`min-h-11 p-2 rounded-xl flex flex-col items-center justify-center border transition-press cursor-pointer ${
                                                            isSelected
                                                                ? "border-emerald-500 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                                                                : "border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                                                        }`}
                                                    >
                                                        <IconComp className="h-4 w-4" />
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Form Actions */}
                                    <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-(--border-subtle)">
                                        <Button
                                            variant="ghost"
                                            type="button"
                                            onClick={() => setFormMode(null)}
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            variant="primary"
                                            type="submit"
                                            disabled={isSubmitting}
                                            isLoading={isSubmitting}
                                        >
                                            {formMode === "create"
                                                ? "Create Category"
                                                : "Save Changes"}
                                        </Button>
                                    </div>
                                </form>
                            ) : (
                                /* List Mode */
                                <div className="mt-4 space-y-5">
                                    {/* Top Action Row */}
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-(--text-muted)">
                                            {categories.length}{" "}
                                            {categories.length === 1
                                                ? "Category"
                                                : "Categories"}{" "}
                                            Configured
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                type="button"
                                                onClick={handleRestorePresets}
                                                leftIcon={
                                                    <RotateCcw className="h-3 w-3" />
                                                }
                                                title="Restore standard recommended Singapore categories"
                                            >
                                                Restore Presets
                                            </Button>
                                            <Button
                                                variant="primary"
                                                size="sm"
                                                type="button"
                                                onClick={handleOpenCreate}
                                                leftIcon={
                                                    <Plus className="h-3.5 w-3.5" />
                                                }
                                            >
                                                Add Category
                                            </Button>
                                        </div>
                                    </div>

                                    {loading ? (
                                        <div className="py-12 text-center text-xs text-(--text-faint)">
                                            Loading categories...
                                        </div>
                                    ) : categories.length === 0 ? (
                                        <div className="py-8 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6">
                                            <Tag className="h-8 w-8 mx-auto text-(--text-faint) mb-2 opacity-50" />
                                            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                                No Categories
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                                                Add a category or restore
                                                presets.
                                            </p>
                                            <div className="mt-4 flex items-center justify-center gap-3">
                                                <Button
                                                    variant="secondary"
                                                    size="sm"
                                                    type="button"
                                                    onClick={
                                                        handleRestorePresets
                                                    }
                                                >
                                                    Restore Presets
                                                </Button>
                                                <Button
                                                    variant="primary"
                                                    size="sm"
                                                    type="button"
                                                    onClick={handleOpenCreate}
                                                    leftIcon={
                                                        <Plus className="h-3.5 w-3.5" />
                                                    }
                                                >
                                                    Add Category
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            {/* Spendable Categories Section */}
                                            <div>
                                                <h4 className="text-xs font-bold uppercase tracking-wider text-(--text-faint) mb-2 flex items-center justify-between">
                                                    <span>
                                                        Spendable (
                                                        {
                                                            spendableCategories.length
                                                        }
                                                        )
                                                    </span>
                                                    <span className="text-2xs lowercase text-(--text-faint) font-normal">
                                                        tracked against monthly
                                                        spend
                                                    </span>
                                                </h4>
                                                <div className="space-y-1.5">
                                                    <AnimatePresence
                                                        initial={false}
                                                    >
                                                        {spendableCategories.map(
                                                            (cat) => {
                                                                const IconComp =
                                                                    getIconComponent(
                                                                        cat.icon,
                                                                    );
                                                                return (
                                                                    <m.div
                                                                        key={
                                                                            cat.id
                                                                        }
                                                                        {...listItem}
                                                                        className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100/60 dark:hover:bg-slate-800/70 transition-colors"
                                                                    >
                                                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                                                            <div
                                                                                className="h-8 w-8 rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs"
                                                                                style={{
                                                                                    backgroundColor:
                                                                                        cat.color ||
                                                                                        "#64748B",
                                                                                }}
                                                                            >
                                                                                <IconComp className="h-4 w-4" />
                                                                            </div>
                                                                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                                                <TruncatedText
                                                                                    text={
                                                                                        cat.name
                                                                                    }
                                                                                    className="text-xs font-bold text-slate-800 dark:text-slate-200"
                                                                                />
                                                                                {cat.member_id && (
                                                                                    <Badge
                                                                                        variant="lilac"
                                                                                        size="sm"
                                                                                        className="shrink-0"
                                                                                    >
                                                                                        {getOwnerName(
                                                                                            cat.member_id,
                                                                                        )}
                                                                                    </Badge>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                        <div className="flex items-center gap-2">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    handleOpenEdit(
                                                                                        cat,
                                                                                    )
                                                                                }
                                                                                className="relative p-1.5 rounded-lg after:absolute after:-inset-2.5 after:content-[''] text-(--text-faint) hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                                                                title="Edit Category"
                                                                            >
                                                                                <Pencil className="h-3.5 w-3.5" />
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    setDeletingCategory(
                                                                                        cat,
                                                                                    )
                                                                                }
                                                                                className="relative p-1.5 rounded-lg after:absolute after:-inset-2.5 after:content-[''] text-(--text-faint) hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                                                                title="Delete Category"
                                                                            >
                                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                            </button>
                                                                        </div>
                                                                    </m.div>
                                                                );
                                                            },
                                                        )}
                                                    </AnimatePresence>
                                                </div>
                                            </div>

                                            {/* Wealth & Fixed Allocation Section */}
                                            <div>
                                                <h4 className="text-xs font-bold uppercase tracking-wider text-(--text-faint) mb-2 flex items-center justify-between">
                                                    <span>
                                                        Wealth & Fixed
                                                        Allocations (
                                                        {
                                                            allocationCategories.length
                                                        }
                                                        )
                                                    </span>
                                                    <span className="text-2xs lowercase text-(--text-faint) font-normal">
                                                        transferred directly
                                                        from gross income
                                                    </span>
                                                </h4>
                                                <div className="space-y-1.5">
                                                    <AnimatePresence
                                                        initial={false}
                                                    >
                                                        {allocationCategories.map(
                                                            (cat) => {
                                                                const IconComp =
                                                                    getIconComponent(
                                                                        cat.icon,
                                                                    );
                                                                return (
                                                                    <m.div
                                                                        key={
                                                                            cat.id
                                                                        }
                                                                        {...listItem}
                                                                        className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100/60 dark:hover:bg-slate-800/70 transition-colors"
                                                                    >
                                                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                                                            <div
                                                                                className="h-8 w-8 rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs"
                                                                                style={{
                                                                                    backgroundColor:
                                                                                        cat.color ||
                                                                                        "#64748B",
                                                                                }}
                                                                            >
                                                                                <IconComp className="h-4 w-4" />
                                                                            </div>
                                                                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                                                <TruncatedText
                                                                                    text={
                                                                                        cat.name
                                                                                    }
                                                                                    className="text-xs font-bold text-slate-800 dark:text-slate-200"
                                                                                />
                                                                                {cat.member_id && (
                                                                                    <Badge
                                                                                        variant="lilac"
                                                                                        size="sm"
                                                                                        className="shrink-0"
                                                                                    >
                                                                                        {getOwnerName(
                                                                                            cat.member_id,
                                                                                        )}
                                                                                    </Badge>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                        <div className="flex items-center gap-2">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    handleOpenEdit(
                                                                                        cat,
                                                                                    )
                                                                                }
                                                                                className="relative p-1.5 rounded-lg after:absolute after:-inset-2.5 after:content-[''] text-(--text-faint) hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                                                                title="Edit Category"
                                                                            >
                                                                                <Pencil className="h-3.5 w-3.5" />
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    setDeletingCategory(
                                                                                        cat,
                                                                                    )
                                                                                }
                                                                                className="relative p-1.5 rounded-lg after:absolute after:-inset-2.5 after:content-[''] text-(--text-faint) hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                                                                title="Delete Category"
                                                                            >
                                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                            </button>
                                                                        </div>
                                                                    </m.div>
                                                                );
                                                            },
                                                        )}
                                                    </AnimatePresence>
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {/* Delete Confirmation Modal */}
                    <ConfirmModal
                        isOpen={Boolean(deletingCategory)}
                        onClose={() => setDeletingCategory(null)}
                        onConfirm={handleDeleteConfirm}
                        title={`Delete "${deletingCategory?.name}"?`}
                        confirmLabel="Delete"
                        isLoading={isSubmitting}
                    >
                        <p className="text-xs text-(--text-muted) leading-relaxed">
                            Removes its budget share. Expenses become
                            uncategorised.
                        </p>
                    </ConfirmModal>
                </div>
            </div>
        </AnimatedModal>
    );
}

export default ManageCategoriesModal;
