/**
 * Expense Form Modal: the one form for adding and editing expenses.
 * - Add mode (default), optionally opened with a savings goal pre-selected
 *   (e.g. from a goal card's Spend button).
 * - Edit mode when `expense` is passed.
 *
 * Minimal by default: Amount, Budget | Goal funding with its picker, and Description.
 * Everything else sits in a collapsed "More" section with smart defaults
 * (today, current member as payer, last split used), summarised on its toggle:
 * - Date chips (Today, Yesterday, 2d ago) + date/time pickers
 * - Payer and Personal / Shared split (custom partner share slider)
 * - Currency with FX conversion
 * - Remarks and #tags
 * "More" opens automatically when any of its non-default fields is set.
 */

import { memberSharePct } from "../../lib/goalShares";
import {
    useState,
    useEffect,
    useMemo,
    useCallback,
    useRef,
    type FormEvent,
} from "react";
import {
    Plus,
    Save,
    Trash2,
    ChevronDown,
    ChevronUp,
    Coins,
} from "lucide-react";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import {
    financeService,
    isMockModeActive,
} from "../../services/financeService";
import { feedback } from "../../lib/delight/feedback";
import { emitAppEvent } from "../../lib/appEvents";
import {
    getTodayDateString,
    getCurrentSingaporeTime,
} from "../../lib/dateUtils";
import {
    isGuessableCategory,
    isSpendableCategory,
} from "../../lib/financialFormulas";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import { formatForeignAmount } from "../../lib/currencyConverter";
import type {
    Category,
    HouseholdMember,
    Expense,
    CreateExpenseInput,
    UpdateExpenseInput,
    SavingsGoal,
    InboxItem,
} from "../../types/finance";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { Alert } from "../ui/Alert";
import { guessCategoryId } from "../../lib/categoryGuess";
import { getStoredLastSplit, storeLastSplit } from "../../lib/lastSplit";
import {
    inboxExpenseEventDetail,
    inboxItemFormValues,
} from "../../lib/capture/inboxExpense";
import { normalizeMerchant } from "../../lib/capture/merchant";
import { TruncatedText } from "../ui/TruncatedText";
import { useAddExpenseMutation } from "../../hooks/finance/expenses";
import { useCategoriesQuery } from "../../hooks/finance/categories";
import { useGoalsQuery } from "../../hooks/finance/goals";
import {
    useConfirmInboxItemMutation,
    useInboxQuery,
} from "../../hooks/finance/inbox";
import {
    buildExpenseInputFromDraft,
    normalizeExpenseTags,
    storeRecentTags,
    type ExpenseFormDraft,
} from "../../lib/expenseFormDraft";
import { ExpenseFormFields } from "./ExpenseFormFields";
import { PiggyArt } from "../piggy/PiggyArt";
import { makeExpenseFormSchema } from "../../lib/schemas/expenses";
import { useFieldErrors } from "../../hooks/useFieldErrors";

const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_GOALS: SavingsGoal[] = [];
const EMPTY_INBOX_ITEMS: InboxItem[] = [];
const INLINE_FIELDS = ["amount", "item", "date"] as const;

export interface ExpenseFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Pass an expense to open the form in Edit mode. */
    expense?: Expense | null;
    /** Add mode: open with Goal funding on and this goal picked. */
    initialGoalId?: string;
    /** Add mode: drop a coin into this piggy bank funded from a budget category. */
    piggyTarget?: { id: string; name: string; isFull?: boolean } | null;
    /** Add mode: prefill fields (deep link, inbox item). */
    initialValues?: ExpenseFormInitialValues;
    /** Add mode: saving confirms this inbox item instead of adding. */
    inboxItemId?: string;
    onExpenseAdded?: (expense: Expense) => Promise<void> | void;
    onExpenseUpdated?: (expense: Expense) => void;
    /** Edit mode: shows a Delete button that asks the caller to confirm. */
    onDelete?: (expense: Expense) => void;
    defaultPayerId?: string;
    defaultShared?: boolean;
    categories?: Category[];
    members?: HouseholdMember[];
    goals?: SavingsGoal[];
    addMutation?: ReturnType<typeof useAddExpenseMutation>;
}

export type ExpenseFormInitialValues = Partial<
    Pick<
        CreateExpenseInput,
        | "amount"
        | "item"
        | "date"
        | "time"
        | "original_currency"
        | "original_amount"
        | "remarks"
        | "category_id"
        | "payer_id"
        | "is_shared"
    >
>;

export function ExpenseFormModal({
    isOpen,
    onClose,
    expense,
    initialGoalId,
    piggyTarget,
    initialValues,
    inboxItemId,
    onExpenseAdded,
    onExpenseUpdated,
    onDelete,
    defaultPayerId,
    defaultShared,
    categories: propCategories,
    members: propMembers,
    goals: propGoals,
    addMutation: propAddMutation,
}: ExpenseFormModalProps) {
    const defaultAddMutation = useAddExpenseMutation();
    const addExpenseMutation = propAddMutation ?? defaultAddMutation;
    const confirmInboxMutation = useConfirmInboxItemMutation();

    // Optional so the form also works outside a HouseholdProvider (e.g. edit from a bare list)
    const household = useOptionalHousehold();
    const ctxMembers = household?.members;
    const activeMember = household?.activeMember ?? null;
    const perspective = household?.perspective ?? "household";
    const isMockMode = household?.isMockMode ?? isMockModeActive();
    const isPhone = usePhoneLayout();
    const isEditMode = Boolean(expense);
    const isPiggyMode = Boolean(piggyTarget && !isEditMode);
    const [showKeypad, setShowKeypad] = useState<boolean>(
        () => isPhone && !expense,
    );

    useEffect(() => {
        if (isOpen) {
            setShowKeypad(isPhone && !isEditMode);
        }
    }, [isOpen, isPhone, isEditMode]);
    const needsMockFallback =
        isMockMode &&
        ((!(propMembers && propMembers.length > 0) &&
            !(ctxMembers && ctxMembers.length > 0)) ||
            !(propCategories && propCategories.length > 0));
    const { members: mockMembers, categories: mockCategories } =
        useLazyMockDefaults(needsMockFallback);

    const members = useMemo(
        () =>
            propMembers && propMembers.length > 0
                ? propMembers
                : ctxMembers && ctxMembers.length > 0
                  ? ctxMembers
                  : isMockMode
                    ? mockMembers
                    : [],
        [propMembers, ctxMembers, isMockMode, mockMembers],
    );
    const { me } = useLoggedInMember(members);

    // Callers may omit categories (piggy deposits, dashboard edits): fetch them here
    const hasPropCategories = Boolean(
        propCategories && propCategories.length > 0,
    );
    const categoriesQuery = useCategoriesQuery({
        enabled: isOpen && !hasPropCategories && !isMockMode,
    });
    const fetchedCategories = categoriesQuery.data;
    const categories = useMemo(
        () =>
            propCategories && propCategories.length > 0
                ? propCategories
                : isMockMode
                  ? mockCategories
                  : (fetchedCategories ?? EMPTY_CATEGORIES),
        [propCategories, isMockMode, mockCategories, fetchedCategories],
    );

    // Preselected category: never Savings, which only a person may pick.
    const defaultCategoryId = useMemo(() => {
        const guessable = categories.filter((c) => isGuessableCategory(c));
        const first = guessable.find((c) => isSpendableCategory(c));
        return (first ?? guessable[0])?.id ?? "";
    }, [categories]);
    // Split default: explicit prop, else the last split used, else Shared in Combined / Personal otherwise
    const resolvedDefaultShared =
        defaultShared ?? getStoredLastSplit() ?? perspective === "household";

    const [draft, setDraft] = useState<ExpenseFormDraft>(() => ({
        amount: 0,
        currencyCode: "SGD",
        customExchangeRate: undefined,
        item: "",
        categoryId: defaultCategoryId,
        partnerCategoryId: "",
        categoryManuallySelected: false,
        isGoalSpend: false,
        selectedGoalId: "",
        payerId: defaultPayerId || activeMember?.id || me?.id || "",
        isShared: resolvedDefaultShared,
        splitRatio: 0.5,
        date: getTodayDateString(),
        time: getCurrentSingaporeTime(),
        remarks: "",
        tags: [],
    }));
    const [initialShowMoreCategories, setInitialShowMoreCategories] =
        useState<boolean>(false);

    // Goals (all goals: achieved goals are fully funded pots you can still spend from)
    const goalsQuery = useGoalsQuery({ enabled: !propGoals && isOpen });
    const goals = useMemo(
        () => propGoals ?? goalsQuery.data ?? EMPTY_GOALS,
        [propGoals, goalsQuery.data],
    );
    const goalsError = goalsQuery.error;

    // Submission State
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    // Inbox: the item this save confirms, and newest items offered as chips
    const [linkedInboxId, setLinkedInboxId] = useState<string | null>(null);
    const wantsInboxChips =
        isOpen && !isEditMode && !inboxItemId && !isPiggyMode;
    const inboxQuery = useInboxQuery({ enabled: wantsInboxChips });
    const inboxData = inboxQuery.data;
    const inboxItems = useMemo(
        () =>
            wantsInboxChips && inboxData?.available
                ? // A card payment is never an expense
                  inboxData.items.filter((i) => i.kind !== "card_payment")
                : EMPTY_INBOX_ITEMS,
        [wantsInboxChips, inboxData],
    );
    const inboxError = inboxQuery.error;
    const [showInboxChips, setShowInboxChips] = useState<boolean>(false);
    const inboxChips = useMemo(() => inboxItems.slice(0, 3), [inboxItems]);

    const patchDraft = useCallback(
        (patch: Partial<ExpenseFormDraft>) => {
            setDraft((prev) => ({ ...prev, ...patch }));
            const touched = Object.keys(patch);
            // Switching goal/budget changes which of these is required.
            if ("isGoalSpend" in patch) {
                touched.push("categoryId", "selectedGoalId");
            }
            clearErrors(...touched);
        },
        [clearErrors],
    );

    useEffect(() => {
        if (!inboxError) return;
        emitAppEvent("app:error", {
            title: "Couldn't load items",
            subtitle:
                inboxError.message || "Auto-logged suggestions unavailable.",
        });
    }, [inboxError]);

    useEffect(() => {
        if (!goalsError) return;
        emitAppEvent("app:error", {
            title: "Couldn't load goals",
            subtitle: goalsError.message || "Savings goals unavailable.",
        });
    }, [goalsError]);

    const applyPrefillToDraft = useCallback(
        (
            base: ExpenseFormDraft,
            values: ExpenseFormInitialValues,
        ): ExpenseFormDraft => {
            const next = { ...base };
            const foreign =
                values.original_currency && values.original_currency !== "SGD";
            if (foreign) {
                next.currencyCode = values.original_currency as string;
                next.amount = values.original_amount ?? values.amount ?? 0;
            } else if (values.amount) {
                next.currencyCode = "SGD";
                next.amount = values.amount;
            }
            if (values.item) {
                next.item = values.item;
                const guessed = guessCategoryId(values.item, categories);
                if (guessed) next.categoryId = guessed;
            }
            if (values.category_id) {
                next.categoryId = values.category_id;
                next.categoryManuallySelected = true;
            }
            if (values.payer_id) next.payerId = values.payer_id;
            if (values.is_shared !== undefined)
                next.isShared = values.is_shared;
            if (values.date) next.date = values.date;
            if (values.time) next.time = values.time;
            if (values.remarks) next.remarks = values.remarks;
            return next;
        },
        [categories],
    );

    const applyPrefill = useCallback(
        (values: ExpenseFormInitialValues) => {
            setDraft((prev) => applyPrefillToDraft(prev, values));
        },
        [applyPrefillToDraft],
    );

    // Reset form once per open session. Members and categories can load or
    // refetch after opening (new identities), which must not wipe the draft.
    const sessionKey = isOpen
        ? `${expense?.id ?? "new"}|${inboxItemId ?? ""}|${initialGoalId ?? ""}|${piggyTarget?.id ?? ""}`
        : null;
    const lastSessionRef = useRef<{
        key: string | null;
        initialValues?: ExpenseFormInitialValues;
    }>({ key: null });
    useEffect(() => {
        const last = lastSessionRef.current;
        if (last.key === sessionKey && last.initialValues === initialValues) {
            return;
        }
        lastSessionRef.current = { key: sessionKey, initialValues };
        if (isOpen && expense) {
            const origCurrency = expense.original_currency || "SGD";
            const savedRate = Number(expense.exchange_rate);
            const existingCategory = categories.find(
                (c) => c.id === expense.category_id,
            );
            setInitialShowMoreCategories(
                Boolean(existingCategory) &&
                    !isSpendableCategory(existingCategory as Category),
            );
            setDraft({
                currencyCode: origCurrency,
                customExchangeRate:
                    origCurrency !== "SGD" && savedRate > 0
                        ? savedRate
                        : undefined,
                amount:
                    expense.original_amount !== undefined &&
                    expense.original_amount !== null
                        ? expense.original_amount
                        : expense.amount,
                item: expense.item,
                categoryId: expense.category_id || "",
                partnerCategoryId: expense.partner_category_id || "",
                categoryManuallySelected: true,
                payerId: expense.payer_id || me?.id || "",
                isShared: expense.is_shared,
                splitRatio: expense.is_shared
                    ? (expense.split_ratio ?? 0.5)
                    : 0.5,
                date: expense.date,
                time: expense.time || "",
                remarks: expense.remarks || "",
                tags: normalizeExpenseTags(expense.tags),
                selectedGoalId: expense.goal_id || "",
                isGoalSpend: Boolean(expense.goal_id),
            });
            setErrorMessage(null);
            resetErrors();
            setIsSubmitting(false);
        } else if (isOpen) {
            const prefilled = categories.find(
                (c) => c.id === initialValues?.category_id,
            );
            setInitialShowMoreCategories(
                Boolean(prefilled) && !isSpendableCategory(prefilled),
            );
            const base: ExpenseFormDraft = {
                amount: 0,
                currencyCode: "SGD",
                customExchangeRate: undefined,
                item: piggyTarget ? `Piggy: ${piggyTarget.name}` : "",
                categoryId: defaultCategoryId,
                partnerCategoryId: "",
                categoryManuallySelected: false,
                payerId: defaultPayerId || activeMember?.id || me?.id || "",
                isShared: piggyTarget
                    ? false
                    : (defaultShared ??
                      getStoredLastSplit() ??
                      perspective === "household"),
                splitRatio: 0.5,
                date: getTodayDateString(),
                time: getCurrentSingaporeTime(),
                remarks: "",
                tags: [],
                selectedGoalId: piggyTarget ? "" : initialGoalId || "",
                isGoalSpend: piggyTarget ? false : Boolean(initialGoalId),
            };
            // Spending from a goal: share the way the goal is shared.
            const fromGoal = initialGoalId
                ? goals.find((g) => g.id === initialGoalId)
                : undefined;
            if (fromGoal && !piggyTarget) {
                const memberIds = members.map((m) => m.id);
                if (fromGoal.owner_id) {
                    base.isShared = false;
                    base.payerId = fromGoal.owner_id;
                } else if (memberIds.length === 2) {
                    const partnerId = memberIds.find(
                        (id) => id !== base.payerId,
                    );
                    if (partnerId && memberIds.includes(base.payerId)) {
                        base.isShared = true;
                        base.splitRatio =
                            memberSharePct(fromGoal, partnerId, memberIds) /
                            100;
                    }
                }
            }
            setDraft(
                initialValues ? applyPrefillToDraft(base, initialValues) : base,
            );
            setErrorMessage(null);
            resetErrors();
            setIsSubmitting(false);
            setLinkedInboxId(inboxItemId ?? null);
            setShowInboxChips(false);
        }
    }, [
        sessionKey,
        isOpen,
        expense,
        initialGoalId,
        piggyTarget,
        initialValues,
        inboxItemId,
        applyPrefillToDraft,
        defaultPayerId,
        defaultShared,
        activeMember,
        me,
        perspective,
        categories,
        defaultCategoryId,
        members,
        goals,
        resetErrors,
    ]);

    // Fill defaults that weren't loaded at open time, leaving user edits alone.
    useEffect(() => {
        if (!isOpen) return;
        if (expense) {
            const existingCategory = categories.find(
                (c) => c.id === expense.category_id,
            );
            if (existingCategory && !isSpendableCategory(existingCategory)) {
                setInitialShowMoreCategories(true);
            }
            return;
        }
        const fallbackPayerId =
            defaultPayerId || activeMember?.id || me?.id || "";
        setDraft((prev) => {
            const patch: Partial<ExpenseFormDraft> = {};
            if (
                !prev.categoryId &&
                !prev.categoryManuallySelected &&
                defaultCategoryId
            ) {
                patch.categoryId =
                    (prev.item && guessCategoryId(prev.item, categories)) ||
                    defaultCategoryId;
            }
            if (!prev.payerId && fallbackPayerId) {
                patch.payerId = fallbackPayerId;
            }
            return Object.keys(patch).length ? { ...prev, ...patch } : prev;
        });
    }, [
        isOpen,
        expense,
        categories,
        defaultCategoryId,
        defaultPayerId,
        activeMember,
        me,
    ]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        // A budget expense needs a category. Old uncategorised expenses can
        // still be edited, unless they're being moved off a goal.
        const parsed = makeExpenseFormSchema({
            hasCategories: categories.length > 0,
            categoryOptional: Boolean(expense && !expense.goal_id),
        }).safeParse(draft);
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();

        const builtInput = buildExpenseInputFromDraft(draft);

        try {
            setIsSubmitting(true);

            if (expense) {
                const updates: UpdateExpenseInput = {
                    ...builtInput,
                    date: draft.date || expense.date,
                    time: draft.time || null,
                    tags: normalizeExpenseTags(draft.tags),
                };
                const updated = await financeService.updateExpense(
                    expense.id,
                    updates,
                );
                if (draft.tags.length > 0) {
                    storeRecentTags(draft.tags);
                }
                feedback.routine("edit");
                onExpenseUpdated?.(updated);
                onClose();
                return;
            }

            const input: CreateExpenseInput = builtInput;

            if (linkedInboxId) {
                const linked = inboxItems.find((i) => i.id === linkedInboxId);
                const expenseId = await confirmInboxMutation.mutateAsync({
                    item: {
                        id: linkedInboxId,
                        merchant_key:
                            linked?.merchant_key ??
                            normalizeMerchant(input.item),
                        suggested_category_id:
                            linked?.suggested_category_id ?? null,
                    },
                    input,
                    via: "edit",
                    guessedCategoryId: linked?.suggested_category_id ?? null,
                });
                if (draft.tags.length > 0) storeRecentTags(draft.tags);
                onExpenseAdded?.(inboxExpenseEventDetail(expenseId, input));
                onClose();
                return;
            }

            // A split the caller set (e.g. a set-aside tile) isn't a habit
            if (!isPiggyMode && draft.isShared !== initialValues?.is_shared) {
                storeLastSplit(draft.isShared);
            }

            // Persist tags globally for recent quick suggestions
            if (draft.tags.length > 0) {
                storeRecentTags(draft.tags);
            }

            // Optimistic mutation: updates cache immediately via onMutate
            try {
                const created = await addExpenseMutation.mutateAsync(input);
                if (typeof window !== "undefined") {
                    window.dispatchEvent(
                        new CustomEvent("expenseAdded", {
                            detail: { ...created, source: "form" },
                        }),
                    );
                }
                await onExpenseAdded?.(created);
            } catch (err) {
                setErrorMessage(
                    err instanceof Error
                        ? err.message
                        : "Failed to save expense",
                );
                return;
            }

            onClose();
            return;
        } catch (err: unknown) {
            setErrorMessage(
                err instanceof Error ? err.message : "Failed to save expense",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-md">
            <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    title={
                        isEditMode
                            ? "Edit Expense"
                            : isPiggyMode
                              ? "Deposit"
                              : "Add Expense"
                    }
                    icon={
                        isEditMode ? (
                            <Save className="h-4.5 w-4.5" strokeWidth={2.5} />
                        ) : isPiggyMode ? (
                            <Coins className="h-4.5 w-4.5" strokeWidth={2.5} />
                        ) : (
                            <Plus className="h-4.5 w-4.5" strokeWidth={2.5} />
                        )
                    }
                    iconBgColor={
                        isEditMode || isPiggyMode
                            ? "bg-(--pastel-butter-light)"
                            : "bg-(--pastel-lilac-light)"
                    }
                    onClose={onClose}
                />

                <ModalBody>
                    {isPiggyMode && piggyTarget && (
                        <div className="flex items-center gap-3 rounded-2xl bg-(--bg-cream) px-3 py-2">
                            <PiggyArt
                                mood={piggyTarget.isFull ? "full" : "idle"}
                                size="sm"
                                className="h-12 w-12 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-(--text-muted)">
                                    Deposit into
                                </p>
                                <p className="text-sm font-semibold font-display text-(--text-ink)">
                                    <TruncatedText text={piggyTarget.name} />
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Error Alert */}
                    {(errorMessage ?? fieldErrors.formError) && (
                        <Alert variant="danger">
                            {errorMessage ?? fieldErrors.formError}
                        </Alert>
                    )}

                    {/* From Inbox: confirm a captured purchase instead of adding a duplicate */}
                    {!isEditMode && !inboxItemId && inboxChips.length > 0 && (
                        <div>
                            <button
                                type="button"
                                aria-expanded={
                                    showInboxChips || Boolean(linkedInboxId)
                                }
                                onClick={() =>
                                    setShowInboxChips((prev) => !prev)
                                }
                                className="flex items-center gap-1 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-(--text-muted) hover:text-(--text-ink) cursor-pointer"
                            >
                                {`Auto-logged (${inboxItems.length})`}
                                {showInboxChips || linkedInboxId ? (
                                    <ChevronUp
                                        className="h-3.5 w-3.5"
                                        strokeWidth={2.5}
                                    />
                                ) : (
                                    <ChevronDown
                                        className="h-3.5 w-3.5"
                                        strokeWidth={2.5}
                                    />
                                )}
                            </button>
                            {(showInboxChips || linkedInboxId) && (
                                <div
                                    className="flex flex-wrap gap-1.5"
                                    aria-label="From auto-logged items"
                                >
                                    {inboxChips.map((chip) => {
                                        const isLinked =
                                            chip.id === linkedInboxId;
                                        return (
                                            <button
                                                key={chip.id}
                                                type="button"
                                                aria-pressed={isLinked}
                                                onClick={() => {
                                                    if (isLinked) {
                                                        setLinkedInboxId(null);
                                                        return;
                                                    }
                                                    setLinkedInboxId(chip.id);
                                                    applyPrefill(
                                                        inboxItemFormValues(
                                                            chip,
                                                            {
                                                                categoryId:
                                                                    chip.suggested_category_id ??
                                                                    null,
                                                                isShared: null,
                                                            },
                                                        ),
                                                    );
                                                }}
                                                className={`flex min-h-10 max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-press active:scale-[0.97] cursor-pointer ${
                                                    isLinked
                                                        ? "border-(--tone-ok) bg-(--tone-ok-bg)"
                                                        : "border-(--border-subtle) bg-(--bg-card) hover:bg-(--bg-cream)"
                                                }`}
                                            >
                                                <TruncatedText
                                                    text={chip.merchant}
                                                    className="min-w-0 max-w-32"
                                                />
                                                <span className="shrink-0 font-num text-(--text-muted)">
                                                    {formatForeignAmount(
                                                        chip.amount,
                                                        chip.currency,
                                                    )}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    <ExpenseFormFields
                        draft={draft}
                        onChange={patchDraft}
                        categories={categories}
                        members={members}
                        goals={goals}
                        onNavigateToGoals={onClose}
                        autoFocusAmount
                        initialShowMoreCategories={initialShowMoreCategories}
                        resetKey={`${isOpen}-${expense?.id ?? "new"}-${inboxItemId ?? ""}-${piggyTarget?.id ?? ""}`}
                        isEditMode={isEditMode}
                        activeMemberId={activeMember?.id ?? null}
                        hideGoalFunding={isPiggyMode}
                        hideSharedSplit={isPiggyMode}
                        showKeypad={showKeypad}
                        onToggleKeypad={() => setShowKeypad((prev) => !prev)}
                        errors={errors}
                    />
                </ModalBody>

                <ModalFooter>
                    {expense && onDelete && (
                        <Button
                            variant="ghost"
                            type="button"
                            className="mr-auto text-(--accent-coral-ink)"
                            aria-label={`Delete ${expense.item}`}
                            disabled={isSubmitting}
                            onClick={() => onDelete(expense)}
                            leftIcon={
                                <Trash2 className="h-4 w-4" strokeWidth={2.5} />
                            }
                        >
                            Delete
                        </Button>
                    )}
                    <Button variant="secondary" type="button" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        disabled={isSubmitting}
                        isLoading={isSubmitting}
                        data-testid={
                            isPiggyMode ? "confirm-drop-coin-btn" : undefined
                        }
                        leftIcon={
                            isEditMode ? (
                                <Save className="h-4 w-4" strokeWidth={2.5} />
                            ) : isPiggyMode ? (
                                <Coins className="h-4 w-4" strokeWidth={2.5} />
                            ) : (
                                <Plus className="h-4 w-4" strokeWidth={2.5} />
                            )
                        }
                    >
                        {isSubmitting
                            ? isPiggyMode
                                ? "Depositing..."
                                : "Saving..."
                            : isEditMode
                              ? "Save"
                              : isPiggyMode
                                ? "Deposit"
                                : linkedInboxId
                                  ? "Confirm"
                                  : "Add"}
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}

export default ExpenseFormModal;
