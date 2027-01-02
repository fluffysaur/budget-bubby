/**
 * AddRecurringModal Component
 * Dialog modal for creating or editing recurring items (insurance, tax, subscriptions, bills, other).
 * Features:
 * - AnimatedModal wrapper + ModalHeader / ModalBody / ModalFooter
 * - Pre-filling for editing existing recurring items
 * - Field validation (Name required, positive Amount)
 * - Frequency selector with conditional renewal month, due day and spend category
 * - Owner selector (partner one, partner two, Joint)
 * - Optional start and end dates (end must be on or after start)
 */

import { useState, useEffect, useMemo, type FormEvent } from "react";
import { Shield } from "lucide-react";
import type {
    Category,
    RecurringItem,
    RecurringItemType,
    RecurringFrequency,
    CreateRecurringItemInput,
    SavingsGoal,
} from "../../types/finance";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { isMockModeActive } from "../../services/financeService";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import {
    Select,
    categoryToSelectOption,
    memberToSelectOption,
    type SelectOption,
} from "../ui/dropdown";
import { Input } from "../ui/Input";
import { DAY_STEPPER } from "../../lib/numberText";
import { NumberField } from "../ui/NumberField";
import { CurrencyInput } from "../ui/CurrencyInput";
import { Textarea } from "../ui/Textarea";
import { formatShortMonth, MONTH_NAMES_FULL } from "../../lib/dateUtils";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import { feedback } from "../../lib/delight/feedback";
import { filterCategoriesForMember } from "../../lib/financialFormulas";
import {
    findDefaultRecurringCategoryId,
    isSpendType,
    resolveGoalLinkedStartDate,
} from "../../lib/recurringItems";
import { Switch } from "../ui/Switch";
import { Alert } from "../ui/Alert";
import { recurringFormSchema } from "../../lib/schemas/recurring";
import { useFieldErrors } from "../../hooks/useFieldErrors";

function useSafeHousehold() {
    const ctx = useOptionalHousehold();
    const isMock = ctx?.isMockMode ?? isMockModeActive();
    const { members: mockMembers } = useLazyMockDefaults(!ctx && isMock);
    if (ctx) {
        return ctx;
    }
    return {
        members: isMock ? mockMembers : [],
        activeMember: null,
        perspective: "household" as const,
        setPerspective: () => {},
        theme: "light" as const,
        toggleTheme: () => {},
        isMockMode: isMock,
        overview: null,
        loading: false,
        refreshData: async () => {},
    };
}

export interface AddRecurringModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (
        itemData: CreateRecurringItemInput & { id?: string },
    ) => void | Promise<void>;
    initialItem?: RecurringItem | null;
    /** Add mode: starting values, e.g. from a spend. Keep it stable while open. */
    prefill?: Partial<CreateRecurringItemInput> | null;
    /** Budget categories for the spend category picker (subscription/bill/other) */
    categories?: Category[];
    /** Household savings goals for optional goal-linked start date */
    goals?: SavingsGoal[];
}

const EMPTY_CATEGORIES: Category[] = [];
const INLINE_FIELDS = [
    "name",
    "amount",
    "dueDay",
    "startDate",
    "endDate",
] as const;
const EMPTY_GOALS: SavingsGoal[] = [];
const GOAL_OFFSET_OPTIONS = [0, 3, 6, 9, 12, 18, 24] as const;

const TYPE_OPTIONS: SelectOption[] = [
    { value: "insurance", label: "🛡️ Insurance" },
    { value: "tax", label: "🏛️ Tax" },
    { value: "subscription", label: "📱 Subscription" },
    { value: "bill", label: "🧾 Bill" },
    { value: "other", label: "📦 Other" },
];

const FREQUENCY_OPTIONS: SelectOption[] = [
    { value: "annually", label: "Yearly" },
    { value: "monthly", label: "Monthly" },
];

const MONTH_OPTIONS: SelectOption[] = MONTH_NAMES_FULL.map((label, idx) => ({
    value: String(idx + 1),
    label: `📅 ${label}`,
}));

export function AddRecurringModal({
    isOpen,
    onClose,
    onSave,
    initialItem = null,
    prefill = null,
    categories = EMPTY_CATEGORIES,
    goals = EMPTY_GOALS,
}: AddRecurringModalProps) {
    const { members, activeMember } = useSafeHousehold();
    const { me } = useLoggedInMember(members);

    // The member in view, else the member using this device, else joint
    const defaultOwnerId = activeMember?.id || me?.id || "joint";

    // Form states
    const [name, setName] = useState<string>("");
    const [type, setType] = useState<RecurringItemType>("insurance");
    const [ownerId, setOwnerId] = useState<string>(defaultOwnerId);
    const [amount, setAmount] = useState<string>("");
    const [frequency, setFrequency] = useState<RecurringFrequency>("annually");
    const [paymentMonth, setPaymentMonth] = useState<number>(1);
    const [dueDay, setDueDay] = useState<string>("");
    const [startDate, setStartDate] = useState<string>("");
    const [endDate, setEndDate] = useState<string>("");
    const [notes, setNotes] = useState<string>("");
    // null = not chosen yet, falls back to the household's lifestyle category
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [paidFromCpfOa, setPaidFromCpfOa] = useState<boolean>(false);
    const [goalId, setGoalId] = useState<string>("");
    const [goalOffsetMonths, setGoalOffsetMonths] = useState<number>(0);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    const linkableGoals = useMemo(
        () =>
            goals.filter(
                (g) => g.status !== "achieved" || g.id === initialItem?.goal_id,
            ),
        [goals, initialItem?.goal_id],
    );

    // Sync state when initialItem changes or modal opens
    useEffect(() => {
        if (isOpen) {
            if (initialItem) {
                setName(initialItem.name);
                setType(initialItem.type);
                setOwnerId(initialItem.owner_id);
                setAmount(String(initialItem.amount));
                setFrequency(initialItem.frequency);
                setPaymentMonth(initialItem.payment_month || 1);
                setDueDay(
                    initialItem.due_day ? String(initialItem.due_day) : "",
                );
                setStartDate(
                    initialItem.start_date
                        ? initialItem.start_date.substring(0, 10)
                        : "",
                );
                setEndDate(
                    initialItem.end_date
                        ? initialItem.end_date.substring(0, 10)
                        : "",
                );
                setNotes(initialItem.notes || "");
                setCategoryId(initialItem.category_id ?? "");
                setPaidFromCpfOa(!!initialItem.paid_from_cpf_oa);
                setGoalId(initialItem.goal_id ?? "");
                setGoalOffsetMonths(initialItem.goal_offset_months ?? 0);
            } else {
                setName(prefill?.name ?? "");
                setType(prefill?.type ?? "insurance");
                setOwnerId(prefill?.owner_id ?? defaultOwnerId);
                setAmount(prefill?.amount ? String(prefill.amount) : "");
                setFrequency(prefill?.frequency ?? "annually");
                setPaymentMonth(prefill?.payment_month ?? 1);
                setDueDay(prefill?.due_day ? String(prefill.due_day) : "");
                setStartDate(prefill?.start_date ?? "");
                setEndDate("");
                setNotes("");
                setCategoryId(prefill?.category_id ?? null);
                setPaidFromCpfOa(false);
                setGoalId("");
                setGoalOffsetMonths(0);
            }
            setErrorMessage(null);
            resetErrors();
            setIsSubmitting(false);
        }
    }, [isOpen, initialItem, prefill, defaultOwnerId, resetErrors]);

    const scopedCategories = useMemo(() => {
        const keepId = initialItem?.category_id;
        if (ownerId !== "joint") {
            return filterCategoriesForMember(categories, ownerId, keepId);
        }
        // Joint items can use what either person still has
        return categories.filter(
            (c) =>
                c.id === keepId ||
                members.length === 0 ||
                members.some(
                    (m) => filterCategoriesForMember([c], m.id).length > 0,
                ),
        );
    }, [categories, ownerId, members, initialItem?.category_id]);

    const categoryOptions = useMemo<SelectOption[]>(
        () => scopedCategories.map(categoryToSelectOption),
        [scopedCategories],
    );

    const ownerOptions = useMemo<SelectOption[]>(
        () => [
            ...members.map(memberToSelectOption),
            ...(ownerId === "joint"
                ? [{ value: "joint", label: "Joint" }]
                : []),
        ],
        [members, ownerId],
    );

    const goalOptions = useMemo<SelectOption[]>(
        () =>
            linkableGoals.map((g) => ({
                value: g.id,
                label: `${g.emoji} ${g.title} (${formatShortMonth(g.target_date)})`,
            })),
        [linkableGoals],
    );

    const offsetOptions = useMemo<SelectOption[]>(() => {
        const choices = GOAL_OFFSET_OPTIONS.includes(
            goalOffsetMonths as (typeof GOAL_OFFSET_OPTIONS)[number],
        )
            ? [...GOAL_OFFSET_OPTIONS]
            : [...GOAL_OFFSET_OPTIONS, goalOffsetMonths].sort((a, b) => a - b);
        return choices.map((m) => ({
            value: String(m),
            label: m === 0 ? "At goal date" : `+${m} months`,
        }));
    }, [goalOffsetMonths]);

    if (!isOpen) return null;

    const showCategory = isSpendType(type);
    const selectedCategoryId =
        categoryId ?? findDefaultRecurringCategoryId(scopedCategories) ?? "";
    const linkedGoal = goalId
        ? (goals.find((g) => g.id === goalId) ?? null)
        : null;
    const effectiveStartDate = linkedGoal?.target_date
        ? resolveGoalLinkedStartDate(linkedGoal.target_date, goalOffsetMonths)
        : startDate;

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        const parsed = recurringFormSchema.safeParse({
            name,
            amount,
            frequency,
            dueDay,
            startDate: effectiveStartDate,
            endDate,
        });
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();
        const {
            name: trimmedName,
            amount: numericAmount,
            dueDay: numericDueDay,
        } = parsed.data;

        try {
            setIsSubmitting(true);
            const payload: CreateRecurringItemInput & { id?: string } = {
                name: trimmedName,
                type,
                owner_id: ownerId,
                amount: Math.round(numericAmount * 100) / 100,
                frequency,
                payment_month:
                    frequency === "annually" ? Number(paymentMonth) : null,
                due_day: numericDueDay,
                category_id: showCategory ? selectedCategoryId || null : null,
                start_date: effectiveStartDate || null,
                end_date: endDate || null,
                notes: notes.trim() || null,
                paid_from_cpf_oa: showCategory && paidFromCpfOa,
                goal_id: goalId || null,
                goal_offset_months: goalId ? goalOffsetMonths : null,
            };

            if (initialItem?.id) {
                payload.id = initialItem.id;
            }

            await onSave(payload);
            feedback.routine("save");
            onClose();
        } catch (err: unknown) {
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to save recurring item",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const isEditing = Boolean(initialItem?.id);

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-md">
            <form
                onSubmit={handleSubmit}
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    id="modal-headline"
                    title={isEditing ? "Edit Recurring" : "Add Recurring"}
                    subtitle={
                        isEditing
                            ? "Update amount or due date"
                            : "Insurance, tax, subscriptions & bills"
                    }
                    icon={<Shield className="h-4.5 w-4.5" strokeWidth={2.5} />}
                    iconBgColor="bg-(--pastel-butter-light)"
                    onClose={onClose}
                />

                <ModalBody>
                    {/* Error notification */}
                    {(errorMessage ?? fieldErrors.formError) && (
                        <Alert variant="danger">
                            {errorMessage ?? fieldErrors.formError}
                        </Alert>
                    )}

                    {/* Name */}
                    <Input
                        id="recurring-name"
                        label="Name *"
                        type="text"
                        placeholder="e.g. Netflix, gym, phone plan, cloud storage"
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value);
                            clearErrors("name");
                        }}
                        error={errors.name}
                    />

                    {/* Type and Owner grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <Select
                                id="recurring-type"
                                label="Type"
                                value={type}
                                onValueChange={(v) =>
                                    setType(v as RecurringItemType)
                                }
                                options={TYPE_OPTIONS}
                            />
                        </div>

                        {members.length > 0 && (
                            <div>
                                <Select
                                    id="recurring-owner"
                                    label="Owner"
                                    value={ownerId}
                                    onValueChange={setOwnerId}
                                    options={ownerOptions}
                                />
                            </div>
                        )}
                    </div>

                    {/* Spend category (subscription / bill / other only) */}
                    {showCategory && (
                        <div>
                            <Select
                                id="recurring-category"
                                label="Category"
                                value={selectedCategoryId}
                                onValueChange={setCategoryId}
                                options={categoryOptions}
                                placeholder="No category"
                                clearable
                            />
                        </div>
                    )}

                    {/* Amount & Frequency grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <CurrencyInput
                            id="recurring-amount"
                            label="Amount *"
                            value={amount}
                            onValueChange={(v) => {
                                setAmount(v);
                                clearErrors("amount");
                            }}
                            error={errors.amount}
                        />

                        <div>
                            <Select
                                id="recurring-frequency"
                                label="Frequency"
                                value={frequency}
                                onValueChange={(v) => {
                                    setFrequency(v as RecurringFrequency);
                                    clearErrors("dueDay");
                                }}
                                options={FREQUENCY_OPTIONS}
                            />
                        </div>
                    </div>

                    {/* Renewal Month (annual only) & Due Day */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {frequency === "annually" && (
                            <div>
                                <Select
                                    id="recurring-month"
                                    label="Renewal Month"
                                    value={String(paymentMonth)}
                                    onValueChange={(v) =>
                                        setPaymentMonth(Number(v))
                                    }
                                    options={MONTH_OPTIONS}
                                />
                            </div>
                        )}
                        <div>
                            <NumberField
                                id="recurring-due-day"
                                label={
                                    frequency === "monthly"
                                        ? "Due Day *"
                                        : "Due Day (Optional)"
                                }
                                stepper={DAY_STEPPER}
                                placeholder="1-31"
                                value={dueDay}
                                onValueChange={(v) => {
                                    setDueDay(v);
                                    clearErrors("dueDay");
                                }}
                                error={errors.dueDay}
                            />
                        </div>
                    </div>

                    {/* Link to goal (optional) */}
                    {linkableGoals.length > 0 && (
                        <div className="space-y-2 rounded-xl border border-(--border-subtle) bg-(--bg-cream) p-3">
                            <div
                                className={`grid gap-3 ${
                                    goalId
                                        ? "grid-cols-1 sm:grid-cols-2"
                                        : "grid-cols-1"
                                }`}
                            >
                                <Select
                                    id="recurring-goal-link"
                                    label="Link to goal"
                                    value={goalId}
                                    onValueChange={(v) => {
                                        setGoalId(v);
                                        clearErrors("startDate", "endDate");
                                    }}
                                    options={goalOptions}
                                    placeholder="None (manual date)"
                                    clearable
                                />
                                {goalId && (
                                    <Select
                                        id="recurring-goal-offset"
                                        label="Offset"
                                        value={String(goalOffsetMonths)}
                                        onValueChange={(v) =>
                                            setGoalOffsetMonths(Number(v))
                                        }
                                        options={offsetOptions}
                                    />
                                )}
                            </div>
                            {linkedGoal && effectiveStartDate && (
                                <p className="text-xs font-medium text-(--text-muted)">
                                    Starts{" "}
                                    <span className="font-num text-(--text-ink)">
                                        {formatShortMonth(effectiveStartDate)}
                                    </span>{" "}
                                    ({effectiveStartDate}) — moves if goal is
                                    delayed
                                </p>
                            )}
                        </div>
                    )}

                    {/* Start & End Dates */}
                    <div className="grid grid-cols-2 gap-3">
                        <Input
                            id="recurring-start-date"
                            label={linkedGoal ? "Start (from goal)" : "Start"}
                            type="date"
                            value={effectiveStartDate}
                            onChange={(e) => {
                                setStartDate(e.target.value);
                                clearErrors("startDate", "endDate");
                            }}
                            error={errors.startDate}
                            disabled={Boolean(linkedGoal)}
                            mono
                        />
                        <Input
                            id="recurring-end-date"
                            label="End (Optional)"
                            type="date"
                            min={effectiveStartDate || undefined}
                            value={endDate}
                            onChange={(e) => {
                                setEndDate(e.target.value);
                                clearErrors("endDate");
                            }}
                            error={errors.endDate}
                            mono
                        />
                    </div>

                    {showCategory && (
                        <Switch
                            id="recurring-paid-from-cpf-oa"
                            label="Paid from CPF OA"
                            hint="Counts against CPF OA growth, not cash savings."
                            checked={paidFromCpfOa}
                            onChange={setPaidFromCpfOa}
                        />
                    )}

                    {/* Notes */}
                    <Textarea
                        label="Notes"
                        id="recurring-notes"
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. GIRO deduction, hospital plan rider details..."
                    />
                </ModalBody>

                <ModalFooter>
                    <Button
                        variant="secondary"
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        disabled={isSubmitting}
                        isLoading={isSubmitting}
                    >
                        {isSubmitting ? "Saving..." : "Save"}
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}

export default AddRecurringModal;
