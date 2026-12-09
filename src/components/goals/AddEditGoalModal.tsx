/**
 * AddEditGoalModal Component
 * Accessible dialog for creating or updating a savings milestone goal.
 * Features:
 * - AnimatedModal wrapper + ModalHeader / ModalBody / ModalFooter
 * - Goal or Buffer type (one buffer per household, funded first)
 * - Emoji input beside the title
 * - Buffer: target = N months of average spending, snapshotted when set,
 *   with "Refresh target"
 * - Title, Target Amount and Target Date inputs (progress comes from the
 *   household pool on the Roadmap, so there is no "saved so far")
 * - Error alerts and accessible form controls
 * - Dual mode: addGoal or updateGoal via financeService
 */

import { useState, useEffect, useMemo, useRef, type FormEvent } from "react";
import { Home, RefreshCw, Target } from "lucide-react";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { Switch } from "../ui/Switch";
import { Input } from "../ui/Input";
import { CurrencyInput } from "../ui/CurrencyInput";
import { FilterChip } from "../ui/FilterChip";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { RangeSlider } from "../ui/RangeSlider";
import { AvatarDot } from "../ui/AvatarDot";
import { TruncatedText } from "../ui/TruncatedText";
import { FIELD_LABEL_CLASS } from "../ui/fieldStyles";
import {
    useAddGoalMutation,
    useUpdateGoalMutation,
} from "../../hooks/finance/goals";
import { formatISODate } from "../../lib/dateUtils";
import { CurrencyText } from "../ui/CurrencyText";
import { feedback } from "../../lib/delight/feedback";
import { formatSGDEstimate, formatSGDTarget } from "../../lib/currency";
import { memberSharePct, splitsFromPct } from "../../lib/goalShares";
import {
    BUFFER_EMOJI,
    BUFFER_MAX_MONTHS,
    BUFFER_MIN_MONTHS,
    DEFAULT_BUFFER_MONTHS,
    bufferTarget,
    clampBufferMonths,
} from "../../lib/roadmap/goalSettings";
import type {
    HouseholdMember,
    SavingsGoal,
    CreateGoalInput,
    GoalType,
} from "../../types/finance";
import { makeGoalFormSchema } from "../../lib/schemas/goals";
import { useFieldErrors } from "../../hooks/useFieldErrors";

export interface AddEditGoalModalProps {
    isOpen: boolean;
    onClose: () => void;
    goal?: SavingsGoal | null;
    onGoalSaved?: (goal: SavingsGoal) => void;
    householdId?: string;
    /** Average monthly spending, for the buffer target. */
    averageMonthlySpend?: number;
    /** The household already has a buffer goal (only one is allowed). */
    hasBufferGoal?: boolean;
    /** Household members, for the owner picker and the split. */
    members?: HouseholdMember[];
    /** Owner preselected on a new goal: a member id, or null for Household. */
    defaultOwnerId?: string | null;
}

const HOUSEHOLD_OWNER = "household";
const INLINE_FIELDS = ["title", "target", "targetDate"] as const;
const EMPTY_MEMBERS: HouseholdMember[] = [];

const CHIP_CLASS =
    "inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-press cursor-pointer";
const CHIP_ON =
    "bg-(--pastel-lilac) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm";
const CHIP_OFF =
    "bg-(--bg-canvas) text-(--text-ink) hover:bg-(--pastel-butter-light) border border-(--border-subtle)";

export function AddEditGoalModal({
    isOpen,
    onClose,
    goal,
    onGoalSaved,
    householdId,
    averageMonthlySpend = 0,
    hasBufferGoal = false,
    members: membersProp,
    defaultOwnerId = null,
}: AddEditGoalModalProps) {
    const members = membersProp ?? EMPTY_MEMBERS;
    const memberKey = members.map((m) => m.id).join(",");
    const memberIds = useMemo(
        () => (memberKey ? memberKey.split(",") : []),
        [memberKey],
    );
    const titleInputRef = useRef<HTMLInputElement>(null);
    const addGoalMutation = useAddGoalMutation();
    const updateGoalMutation = useUpdateGoalMutation();

    // Form State
    const [emoji, setEmoji] = useState<string>("🎯");
    const [title, setTitle] = useState<string>("");
    const [targetAmount, setTargetAmount] = useState<string>("");
    const [targetDate, setTargetDate] = useState<string>("");
    const [useCpfOa, setUseCpfOa] = useState<boolean>(false);
    const [cpfOaCap, setCpfOaCap] = useState<string>("");
    const [goalType, setGoalType] = useState<GoalType>("standard");
    const [bufferMonths, setBufferMonths] = useState<number>(
        DEFAULT_BUFFER_MONTHS,
    );
    const [ownerId, setOwnerId] = useState<string>(HOUSEHOLD_OWNER);
    const [firstPct, setFirstPct] = useState<number>(50);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    // Reset or populate state whenever isOpen or goal changes
    useEffect(() => {
        if (isOpen) {
            if (goal) {
                setEmoji(goal.emoji || "🎯");
                setTitle(goal.title);
                setTargetAmount(goal.target_amount.toString());
                setTargetDate(
                    goal.target_date ? goal.target_date.substring(0, 10) : "",
                );
                setUseCpfOa(!!goal.use_cpf_oa);
                setCpfOaCap(
                    goal.cpf_oa_cap != null ? goal.cpf_oa_cap.toString() : "",
                );
                setGoalType(
                    goal.goal_type === "buffer" ? "buffer" : "standard",
                );
                setBufferMonths(
                    clampBufferMonths(
                        goal.buffer_months ?? DEFAULT_BUFFER_MONTHS,
                    ),
                );
                setOwnerId(goal.owner_id ?? HOUSEHOLD_OWNER);
                setFirstPct(
                    memberIds[0] && !goal.owner_id
                        ? memberSharePct(goal, memberIds[0], memberIds)
                        : 50,
                );
            } else {
                setOwnerId(
                    defaultOwnerId && memberIds.includes(defaultOwnerId)
                        ? defaultOwnerId
                        : HOUSEHOLD_OWNER,
                );
                setFirstPct(50);
                setEmoji("🎯");
                setGoalType("standard");
                setBufferMonths(DEFAULT_BUFFER_MONTHS);
                setUseCpfOa(false);
                setCpfOaCap("");
                setTitle("");
                setTargetAmount("");
                const oneYearAhead = new Date();
                oneYearAhead.setFullYear(oneYearAhead.getFullYear() + 1);
                setTargetDate(formatISODate(oneYearAhead));
            }
            setErrorMessage(null);
            resetErrors();
            setIsSubmitting(false);

            const timer = setTimeout(() => {
                titleInputRef.current?.focus();
            }, 50);
            return () => clearTimeout(timer);
        }
    }, [isOpen, goal, memberIds, defaultOwnerId, resetErrors]);

    if (!isOpen) return null;

    const isBuffer = goalType === "buffer";
    const numericTarget = parseFloat(targetAmount) || 0;
    // Buffer is offered on a new goal unless the household already has one.
    const canChooseType = !goal && !hasBufferGoal;

    // The picker needs a partner to share with; the split needs exactly two.
    const canPickOwner = members.length >= 2 && !isBuffer;
    const effectiveOwner = isBuffer
        ? null
        : members.length >= 2
          ? ownerId === HOUSEHOLD_OWNER
              ? null
              : ownerId
          : (goal?.owner_id ?? null);
    const showSplit =
        canPickOwner && effectiveOwner === null && members.length === 2;
    const firstMember = members[0];
    const secondMember = members[1];
    const splitShares =
        firstMember && secondMember
            ? [
                  { member: firstMember, pct: firstPct },
                  { member: secondMember, pct: 100 - firstPct },
              ]
            : [];
    // Every tab carries a 20px dot so all three sit at the same height.
    const ownerTabs = [
        {
            id: HOUSEHOLD_OWNER,
            label: (
                <span className="flex items-center gap-1.5">
                    <span
                        aria-hidden="true"
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-(--border-ink) bg-(--bg-card) sm:border-2"
                    >
                        <Home className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    Household
                </span>
            ),
        },
        ...members.map((m) => ({
            id: m.id,
            label: (
                <span className="flex items-center gap-1.5">
                    <AvatarDot
                        member={m}
                        members={members}
                        name={m.display_name}
                        size="sm"
                        decorative
                    />
                    <span className="block max-w-24 truncate">
                        {m.display_name}
                    </span>
                </span>
            ),
        })),
    ];
    const chooseOwner = (next: string) => {
        setOwnerId(next);
        // Household starts even; individual goals carry no split.
        if (next === HOUSEHOLD_OWNER) setFirstPct(50);
    };

    const chooseType = (next: GoalType) => {
        setGoalType(next);
        if (next === "buffer") {
            setEmoji(BUFFER_EMOJI);
            if (!title.trim()) {
                setTitle("Buffer");
            }
            setTargetAmount(
                String(bufferTarget(bufferMonths, averageMonthlySpend)),
            );
        } else {
            if (emoji === BUFFER_EMOJI) setEmoji("🎯");
            if (title.trim() === "Buffer") setTitle("");
            setTargetAmount("");
        }
    };

    /** Sets the months and snapshots the target from today's average. */
    const snapshotBuffer = (months: number) => {
        const clamped = clampBufferMonths(months);
        setBufferMonths(clamped);
        setTargetAmount(String(bufferTarget(clamped, averageMonthlySpend)));
        clearErrors("target");
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        const parsed = makeGoalFormSchema({ isBuffer }).safeParse({
            title,
            target: numericTarget,
            targetDate,
        });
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

            // Ensure normalized date string
            const normalizedDate =
                targetDate.length === 7 ? `${targetDate}-01` : targetDate;

            const parsedCap = parseFloat(cpfOaCap);
            const cpfOn = useCpfOa && !isBuffer;
            const cpfFields = {
                use_cpf_oa: cpfOn,
                cpf_oa_cap:
                    cpfOn && Number.isFinite(parsedCap) && parsedCap > 0
                        ? Math.round(parsedCap * 100) / 100
                        : null,
                goal_type: goalType,
                buffer_months: isBuffer ? bufferMonths : null,
                owner_id: effectiveOwner,
                member_splits:
                    effectiveOwner === null && members.length === 2
                        ? splitsFromPct(memberIds, firstPct)
                        : null,
            };

            if (goal) {
                // Update Mode
                const updated = await updateGoalMutation.mutateAsync({
                    id: goal.id,
                    updates: {
                        emoji: emoji || "🎯",
                        title: title.trim(),
                        target_amount: numericTarget,
                        target_date: normalizedDate,
                        ...cpfFields,
                    },
                });
                feedback.routine("save");
                onGoalSaved?.(updated);
            } else {
                // Create Mode
                const input: CreateGoalInput = {
                    household_id: householdId,
                    emoji: emoji || "🎯",
                    title: title.trim(),
                    target_amount: numericTarget,
                    target_date: normalizedDate,
                    ...cpfFields,
                };
                const created = await addGoalMutation.mutateAsync(input);
                feedback.routine("save");
                onGoalSaved?.(created);
            }

            onClose();
        } catch (err: unknown) {
            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to save savings goal",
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
                    id="goal-modal-title"
                    title={
                        isBuffer
                            ? goal
                                ? "Edit Buffer"
                                : "New Buffer"
                            : goal
                              ? "Edit Savings Goal"
                              : "New Savings Goal"
                    }
                    icon={<Target className="h-4.5 w-4.5" strokeWidth={2.5} />}
                    iconBgColor="bg-(--pastel-butter-light)"
                    onClose={onClose}
                />

                <ModalBody>
                    {/* Error Alert */}
                    {(errorMessage ?? fieldErrors.formError) && (
                        <Alert variant="danger">
                            {errorMessage ?? fieldErrors.formError}
                        </Alert>
                    )}

                    {canChooseType && (
                        <div
                            role="radiogroup"
                            aria-label="Goal type"
                            className="grid grid-cols-2 gap-1.5"
                        >
                            {(
                                [
                                    ["standard", "Goal", "🎯"],
                                    ["buffer", "Buffer", BUFFER_EMOJI],
                                ] as const
                            ).map(([value, label, icon]) => (
                                <button
                                    key={value}
                                    type="button"
                                    role="radio"
                                    aria-checked={goalType === value}
                                    onClick={() => chooseType(value)}
                                    className={`${CHIP_CLASS} min-h-11 justify-center ${
                                        goalType === value ? CHIP_ON : CHIP_OFF
                                    }`}
                                >
                                    <span className="text-sm">{icon}</span>
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}

                    {isBuffer ? (
                        <div>
                            <label
                                htmlFor="goal-buffer-months"
                                className={`${FIELD_LABEL_CLASS} mb-1.5`}
                            >
                                Months of spending
                            </label>
                            <div className="flex items-center gap-2">
                                <Input
                                    id="goal-buffer-months"
                                    containerClassName="w-20 shrink-0"
                                    type="number"
                                    inputMode="numeric"
                                    min={BUFFER_MIN_MONTHS}
                                    max={BUFFER_MAX_MONTHS}
                                    step={1}
                                    value={bufferMonths}
                                    onChange={(e) =>
                                        snapshotBuffer(Number(e.target.value))
                                    }
                                    mono
                                    className="text-center"
                                />
                                <span className="min-w-0 flex-1 text-xs text-(--text-muted)">
                                    ×{" "}
                                    <CurrencyText
                                        formatted={formatSGDEstimate(
                                            averageMonthlySpend,
                                        )}
                                    />{" "}
                                    avg/mo
                                </span>
                            </div>
                            {goal && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="mt-1.5 min-h-11"
                                    onClick={() => snapshotBuffer(bufferMonths)}
                                    leftIcon={
                                        <RefreshCw
                                            className="h-3.5 w-3.5"
                                            strokeWidth={2.5}
                                        />
                                    }
                                >
                                    Refresh target
                                </Button>
                            )}
                        </div>
                    ) : null}

                    {/* Emoji + Goal Title */}
                    <div className="flex items-end gap-2">
                        {!isBuffer && (
                            <Input
                                type="text"
                                aria-label="Custom Emoji"
                                value={emoji}
                                onChange={(e) => setEmoji(e.target.value)}
                                maxLength={4}
                                containerClassName="w-16 shrink-0"
                                className="text-center"
                                placeholder="🎯"
                            />
                        )}
                        <Input
                            id="goal-title"
                            label="Goal Title *"
                            ref={titleInputRef}
                            type="text"
                            placeholder="e.g. Wedding Banquet, HDB Renovation"
                            value={title}
                            onChange={(e) => {
                                setTitle(e.target.value);
                                clearErrors("title");
                            }}
                            error={errors.title}
                            containerClassName="min-w-0 flex-1"
                        />
                    </div>

                    {/* Target Amount & Target Date Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <CurrencyInput
                            id="goal-target"
                            label="Target *"
                            min="0.01"
                            placeholder="20,000"
                            value={targetAmount}
                            readOnly={isBuffer}
                            onChange={(e) => {
                                setTargetAmount(e.target.value);
                                clearErrors("target");
                            }}
                            error={errors.target}
                        />

                        <Input
                            id="goal-date"
                            label={isBuffer ? "Build By" : "Target Date"}
                            type="date"
                            value={targetDate}
                            onChange={(e) => {
                                setTargetDate(e.target.value);
                                clearErrors("targetDate");
                            }}
                            error={errors.targetDate}
                            mono
                            className="cursor-pointer"
                        />
                    </div>

                    {canPickOwner && (
                        <div>
                            <span className={`${FIELD_LABEL_CLASS} mb-1.5`}>
                                Owner
                            </span>
                            <SegmentedTabs
                                tabs={ownerTabs}
                                activeTab={ownerId}
                                onChange={chooseOwner}
                                ariaLabel="Goal owner"
                                accent="lilac"
                                size="sm"
                                tabClassName="h-10"
                            />
                        </div>
                    )}

                    {showSplit && firstMember && secondMember && (
                        <div data-testid="goal-split">
                            <span className={`${FIELD_LABEL_CLASS} mb-1.5`}>
                                Split
                            </span>
                            <div className="grid grid-cols-2 gap-3 text-xs text-(--text-muted)">
                                {splitShares.map(({ member, pct }) => (
                                    <div key={member.id} className="min-w-0">
                                        <TruncatedText
                                            text={member.display_name}
                                            className="font-bold"
                                        />
                                        <div className="font-mono-num">
                                            <span className="font-black text-(--text-ink)">
                                                {pct}%
                                            </span>{" "}
                                            <CurrencyText
                                                formatted={formatSGDTarget(
                                                    Math.round(
                                                        (numericTarget * pct) /
                                                            100,
                                                    ),
                                                )}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-1 flex items-center gap-3">
                                <RangeSlider
                                    min="0"
                                    max="100"
                                    step="5"
                                    aria-label={`${firstMember.display_name} share`}
                                    value={firstPct}
                                    onValueChange={(v) =>
                                        setFirstPct(parseFloat(v))
                                    }
                                    className="min-h-11 min-w-0 flex-1 cursor-pointer accent-(--pastel-lilac)"
                                />
                                <FilterChip
                                    selected={firstPct === 50}
                                    onClick={() => setFirstPct(50)}
                                    className="min-h-11"
                                >
                                    50/50
                                </FilterChip>
                            </div>
                        </div>
                    )}

                    {!isBuffer && (
                        <div>
                            <Switch
                                id="goal-use-cpf-oa"
                                label="Use CPF OA"
                                hint="Funds this goal from your CPF OA first."
                                checked={useCpfOa}
                                onChange={setUseCpfOa}
                            />
                            {useCpfOa && (
                                <div className="mt-2">
                                    <CurrencyInput
                                        id="goal-cpf-cap"
                                        label="Up to"
                                        min="0"
                                        placeholder="No cap"
                                        value={cpfOaCap}
                                        onChange={(e) =>
                                            setCpfOaCap(e.target.value)
                                        }
                                    />
                                    <a
                                        href="https://www.cpf.gov.sg/member/tools-and-services/calculators"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1.5 inline-flex min-h-11 items-center text-xs font-bold text-(--text-muted) underline hover:text-(--text-ink)"
                                    >
                                        Check CPF limits
                                    </a>
                                </div>
                            )}
                        </div>
                    )}

                    <p className="text-xs text-(--text-muted)">
                        {isBuffer
                            ? "Filled first, before every goal."
                            : "Filled from your household pool in date order."}
                    </p>
                </ModalBody>

                <ModalFooter>
                    <Button
                        variant="ghost"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        isLoading={isSubmitting}
                        disabled={isSubmitting}
                    >
                        {goal ? "Save" : "Create"}
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}

export default AddEditGoalModal;
