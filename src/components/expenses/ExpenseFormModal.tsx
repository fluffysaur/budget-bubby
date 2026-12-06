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
    PiggyBank as PiggyBankIcon,
} from "lucide-react";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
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
    isLoggableCategory,
    isSpendableCategory,
} from "../../lib/financialFormulas";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import { formatForeignAmount } from "../../lib/currencyConverter";
import { formatSGDTarget } from "../../lib/currency";
import { canManagePiggy, piggyTotal } from "../../lib/piggyBank";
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
import {
    useAddExpenseMutation,
    useDeleteExpenseMutation,
} from "../../hooks/finance/expenses";
import { useGoalsQuery } from "../../hooks/finance/goals";
import {
    useAddPiggyCoinMutation,
    usePiggyBanksQuery,
} from "../../hooks/finance/piggy";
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
import {
    ExpenseFormFields,
    type PiggyFundingOption,
} from "./ExpenseFormFields";
import { PiggyArt } from "../piggy/PiggyArt";
import { CurrencyText } from "../ui/CurrencyText";

const EMPTY_GOALS: SavingsGoal[] = [];
const EMPTY_INBOX_ITEMS: InboxItem[] = [];

export interface ExpenseFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Pass an expense to open the form in Edit mode. */
    expense?: Expense | null;
    /** Add mode: open with Goal funding on and this goal picked. */
    initialGoalId?: string;
    /** Add mode: drop a coin into this piggy bank funded from a budget category. */
    piggyTarget?: { id: string; name: string; isFull?: boolean } | null;
    /** Add mode: spend/withdraw from this piggy bank without breaking it. */
    piggySpendTarget?: {
        id: string;
        name: string;
        balance: number;
        isShared: boolean;
        isFull?: boolean;
    } | null;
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
    piggySpendTarget,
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
    const addPiggyCoinMutation = useAddPiggyCoinMutation();
    const deleteExpenseMutation = useDeleteExpenseMutation();

    // Optional so the form also works outside a HouseholdProvider (e.g. edit from a bare list)
    const household = useOptionalHousehold();
    const ctxMembers = household?.members;
    const activeMember = household?.activeMember ?? null;
    const perspective = household?.perspective ?? "household";
    const isMockMode = household?.isMockMode ?? isMockModeActive();
    const isEditMode = Boolean(expense);
    const isPiggyMode = Boolean(piggyTarget && !isEditMode);
    const isPiggySpendMode = Boolean(piggySpendTarget && !isEditMode);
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

    const categories = useMemo(
        () =>
            propCategories && propCategories.length > 0
                ? propCategories
                : isMockMode
                  ? mockCategories
                  : [],
        [propCategories, isMockMode, mockCategories],
    );

    // Savings is a target, not a spending bucket: it can't be logged against.
    const loggableCategories = useMemo(
        () => categories.filter((c) => isLoggableCategory(c)),
        [categories],
    );
    const spendableCategories = useMemo(
        () => loggableCategories.filter((c) => isSpendableCategory(c)),
        [loggableCategories],
    );
    // Split default: explicit prop, else the last split used, else Shared in Combined / Personal otherwise
    const resolvedDefaultShared =
        defaultShared ?? getStoredLastSplit() ?? perspective === "household";

    const [draft, setDraft] = useState<ExpenseFormDraft>(() => ({
        amount: 0,
        currencyCode: "SGD",
        customExchangeRate: undefined,
        item: "",
        categoryId:
            spendableCategories[0]?.id || loggableCategories[0]?.id || "",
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

    const piggyQuery = usePiggyBanksQuery();
    const piggyFundingOptions = useMemo<PiggyFundingOption[]>(() => {
        const piggies = piggyQuery.data?.piggies ?? [];
        const coins = piggyQuery.data?.coins ?? [];
        const options: PiggyFundingOption[] = [];
        for (const p of piggies) {
            if (p.smashed_at) continue;
            if (!canManagePiggy(p, me?.id ?? null)) continue;
            const balance = piggyTotal(coins, p.id);
            if (balance <= 0) continue;
            options.push({
                id: p.id,
                name: p.name,
                balance,
                isShared: p.owner_id === null,
            });
        }
        if (
            piggySpendTarget &&
            !options.some((o) => o.id === piggySpendTarget.id)
        ) {
            options.unshift({
                id: piggySpendTarget.id,
                name: piggySpendTarget.name,
                balance: piggySpendTarget.balance,
                isShared: piggySpendTarget.isShared,
            });
        }
        return options;
    }, [piggyQuery.data, me?.id, piggySpendTarget]);

    // Submission State
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Inbox: the item this save confirms, and newest items offered as chips
    const [linkedInboxId, setLinkedInboxId] = useState<string | null>(null);
    const wantsInboxChips =
        isOpen &&
        !isEditMode &&
        !inboxItemId &&
        !isPiggyMode &&
        !isPiggySpendMode;
    const inboxQuery = useInboxQuery({ enabled: wantsInboxChips });
    const inboxData = inboxQuery.data;
    const inboxItems = useMemo(
        () =>
            wantsInboxChips && inboxData?.available
                ? inboxData.items
                : EMPTY_INBOX_ITEMS,
        [wantsInboxChips, inboxData],
    );
    const inboxError = inboxQuery.error;
    const [showInboxChips, setShowInboxChips] = useState<boolean>(false);
    const inboxChips = useMemo(() => inboxItems.slice(0, 3), [inboxItems]);

    const patchDraft = useCallback((patch: Partial<ExpenseFormDraft>) => {
        setDraft((prev) => ({ ...prev, ...patch }));
    }, []);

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
                const guessed = guessCategoryId(
                    values.item,
                    loggableCategories,
                );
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
        [loggableCategories],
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
        ? `${expense?.id ?? "new"}|${inboxItemId ?? ""}|${initialGoalId ?? ""}|${piggyTarget?.id ?? ""}|${piggySpendTarget?.id ?? ""}`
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
                selectedPiggyId: expense.piggy_id || "",
                isPiggySpend: Boolean(expense.piggy_id),
            });
            setErrorMessage(null);
            setIsSubmitting(false);
        } else if (isOpen) {
            setInitialShowMoreCategories(false);
            const base: ExpenseFormDraft = {
                amount: piggySpendTarget ? piggySpendTarget.balance : 0,
                currencyCode: "SGD",
                customExchangeRate: undefined,
                item: piggyTarget ? `Piggy: ${piggyTarget.name}` : "",
                categoryId:
                    spendableCategories[0]?.id ||
                    loggableCategories[0]?.id ||
                    "",
                partnerCategoryId: "",
                categoryManuallySelected: false,
                payerId: defaultPayerId || activeMember?.id || me?.id || "",
                isShared: piggyTarget
                    ? false
                    : piggySpendTarget
                      ? piggySpendTarget.isShared
                      : (defaultShared ??
                        getStoredLastSplit() ??
                        perspective === "household"),
                splitRatio: 0.5,
                date: getTodayDateString(),
                time: getCurrentSingaporeTime(),
                remarks: "",
                tags: [],
                selectedGoalId:
                    piggyTarget || piggySpendTarget ? "" : initialGoalId || "",
                isGoalSpend:
                    piggyTarget || piggySpendTarget
                        ? false
                        : Boolean(initialGoalId),
                selectedPiggyId: piggySpendTarget ? piggySpendTarget.id : "",
                isPiggySpend: Boolean(piggySpendTarget),
            };
            setDraft(
                initialValues ? applyPrefillToDraft(base, initialValues) : base,
            );
            setErrorMessage(null);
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
        piggySpendTarget,
        initialValues,
        inboxItemId,
        applyPrefillToDraft,
        defaultPayerId,
        defaultShared,
        activeMember,
        me,
        perspective,
        categories,
        spendableCategories,
        loggableCategories,
        members,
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
        const fallbackCategoryId =
            spendableCategories[0]?.id || loggableCategories[0]?.id || "";
        const fallbackPayerId =
            defaultPayerId || activeMember?.id || me?.id || "";
        setDraft((prev) => {
            const patch: Partial<ExpenseFormDraft> = {};
            if (
                !prev.categoryId &&
                !prev.categoryManuallySelected &&
                fallbackCategoryId
            ) {
                patch.categoryId =
                    (prev.item &&
                        guessCategoryId(prev.item, loggableCategories)) ||
                    fallbackCategoryId;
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
        spendableCategories,
        loggableCategories,
        defaultPayerId,
        activeMember,
        me,
    ]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        if (isNaN(draft.amount) || draft.amount <= 0) {
            setErrorMessage(
                "Please enter a valid expense amount greater than 0",
            );
            return;
        }

        if (!draft.item.trim()) {
            setErrorMessage("Please enter a description for this expense");
            return;
        }

        if (draft.isGoalSpend && !draft.selectedGoalId) {
            setErrorMessage(
                "Please select which savings goal funds this expense",
            );
            return;
        }
        if (draft.isPiggySpend) {
            if (!draft.selectedPiggyId) {
                setErrorMessage("Please pick a piggy bank");
                return;
            }
            const chosenPiggy = piggyFundingOptions.find(
                (p) => p.id === draft.selectedPiggyId,
            );
            if (chosenPiggy && draft.amount > chosenPiggy.balance + 0.001) {
                setErrorMessage(
                    `Amount exceeds ${chosenPiggy.name} balance (${formatSGDTarget(chosenPiggy.balance)})`,
                );
                return;
            }
        }

        // A budget expense needs a category. Old uncategorised expenses can
        // still be edited, unless they're being moved off a goal or piggy.
        if (
            !draft.isGoalSpend &&
            !draft.isPiggySpend &&
            !draft.categoryId &&
            categories.length > 0 &&
            (!expense || expense.goal_id || expense.piggy_id)
        ) {
            setErrorMessage("Please pick a category for this expense");
            return;
        }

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

            if (!isPiggyMode && !isPiggySpendMode) {
                storeLastSplit(draft.isShared);
            }

            // Persist tags globally for recent quick suggestions
            if (draft.tags.length > 0) {
                storeRecentTags(draft.tags);
            }

            // Optimistic mutation: updates cache immediately via onMutate
            try {
                const created = await addExpenseMutation.mutateAsync(input);
                if (created.piggy_id && !isPiggyMode) {
                    try {
                        await addPiggyCoinMutation.mutateAsync({
                            piggy_id: created.piggy_id,
                            member_id: created.payer_id,
                            expense_id: created.id,
                            amount: -created.amount,
                            note: created.item,
                        });
                    } catch (coinErr) {
                        await deleteExpenseMutation
                            .mutateAsync(created.id)
                            .catch(() => {});
                        throw coinErr;
                    }
                }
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
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    title={
                        isEditMode
                            ? "Edit Expense"
                            : isPiggyMode
                              ? "Drop Coin"
                              : isPiggySpendMode
                                ? "Spend from Piggy"
                                : "Add Expense"
                    }
                    icon={
                        isEditMode ? (
                            <Save className="h-4.5 w-4.5" strokeWidth={2.5} />
                        ) : isPiggyMode ? (
                            <Coins className="h-4.5 w-4.5" strokeWidth={2.5} />
                        ) : isPiggySpendMode ? (
                            <PiggyBankIcon
                                className="h-4.5 w-4.5"
                                strokeWidth={2.5}
                            />
                        ) : (
                            <Plus className="h-4.5 w-4.5" strokeWidth={2.5} />
                        )
                    }
                    iconBgColor={
                        isEditMode || isPiggyMode
                            ? "bg-(--pastel-butter-light)"
                            : isPiggySpendMode
                              ? "bg-(--pastel-pink-light)"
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
                                <p className="text-xs font-bold text-(--text-muted)">
                                    Drop coins into
                                </p>
                                <p className="text-sm font-black font-display text-(--text-ink)">
                                    <TruncatedText text={piggyTarget.name} />
                                </p>
                            </div>
                        </div>
                    )}

                    {isPiggySpendMode && piggySpendTarget && (
                        <div className="flex items-center gap-3 rounded-2xl bg-(--bg-cream) px-3 py-2">
                            <PiggyArt
                                mood={piggySpendTarget.isFull ? "full" : "idle"}
                                size="sm"
                                className="h-12 w-12 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-(--text-muted)">
                                    Spend from
                                </p>
                                <p className="text-sm font-black font-display text-(--text-ink)">
                                    <TruncatedText
                                        text={piggySpendTarget.name}
                                    />
                                </p>
                            </div>
                            <span className="shrink-0 text-xs font-black text-(--text-ink)">
                                <CurrencyText
                                    amount={piggySpendTarget.balance}
                                />
                            </span>
                        </div>
                    )}

                    {/* Error Alert */}
                    {errorMessage && (
                        <Alert variant="danger">{errorMessage}</Alert>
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
                                                className={`flex min-h-10 max-w-full items-center gap-1.5 rounded-xl border-2 border-(--border-ink) px-2.5 py-1 text-xs font-bold transition-press active:translate-x-0.5 active:translate-y-0.5 cursor-pointer ${
                                                    isLinked
                                                        ? "bg-(--pastel-mint-light) shadow-cute-sm"
                                                        : "bg-(--bg-card) hover:bg-(--bg-cream)"
                                                }`}
                                            >
                                                <TruncatedText
                                                    text={chip.merchant}
                                                    className="min-w-0 max-w-32"
                                                />
                                                <span className="shrink-0 font-mono-num text-(--text-muted)">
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
                        piggies={piggyFundingOptions}
                        onNavigateToGoals={onClose}
                        autoFocusAmount
                        initialShowMoreCategories={initialShowMoreCategories}
                        resetKey={`${isOpen}-${expense?.id ?? "new"}-${inboxItemId ?? ""}-${piggyTarget?.id ?? ""}-${piggySpendTarget?.id ?? ""}`}
                        isEditMode={isEditMode}
                        activeMemberId={activeMember?.id ?? null}
                        hideGoalFunding={isPiggyMode || isPiggySpendMode}
                        hideSharedSplit={isPiggyMode}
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
                                ? "Dropping..."
                                : "Saving..."
                            : isEditMode
                              ? "Save"
                              : isPiggyMode
                                ? "Drop Coin"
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
