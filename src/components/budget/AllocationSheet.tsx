/**
 * AllocationSheet Component
 * Opens from a budget row: how the category is doing, and − / + with a
 * typeable amount per person. Buffer absorbs each change, so the plan always
 * totals 100%. Buffer, past months and plans without a Buffer are view-only
 * here; the full editor handles the rest.
 */

import { useId, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { AvatarDot } from "../ui/AvatarDot";
import { Button } from "../ui/Button";
import { CurrencyInput } from "../ui/CurrencyInput";
import { CurrencyText } from "../ui/CurrencyText";
import { useSaveBudgetPlan } from "../../hooks/finance/budgetPlan";
import { getCurrencySymbol } from "../../lib/currency";
import { feedback } from "../../lib/delight/feedback";
import {
    computeSpendableCategoryViews,
    filterCategoriesForMember,
    isBufferCategory,
    isSpendableCategory,
} from "../../lib/financialFormulas";
import {
    buildPlanAllocations,
    changeAllocation,
    getAllocationPlan,
    getPlanPool,
    stepAllocation,
} from "../../lib/budgetPlan";
import { getRecurringMonthlyShare } from "../../lib/recurringItems";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    HouseholdMember,
    MonthlyBudgetCategoryDetail,
    RecurringItem,
} from "../../types/finance";

const EMPTY_RECURRING: RecurringItem[] = [];

export interface AllocationSheetProps {
    isOpen: boolean;
    onClose: () => void;
    categoryId: string;
    /** The month's categories, as shown on the page. */
    details: MonthlyBudgetCategoryDetail[];
    /** Whose amounts to show: one person, or everyone in Combined. */
    members: HouseholdMember[];
    categories: Category[];
    profiles: BaseBudgetProfile[];
    allocations: BaseProfileAllocation[];
    recurringItems?: RecurringItem[];
    selectedMonth: string;
    /** Past or locked month. */
    readOnly?: boolean;
    onOpenEditor: (memberId?: string) => void;
    onSaved?: () => void;
}

const amountText = (amount: number) => String(Math.round(amount * 100) / 100);

function DetailRow({
    label,
    amount,
    tone = "",
}: {
    label: string;
    amount: number;
    tone?: string;
}) {
    return (
        <div className={`flex items-baseline justify-between gap-3 ${tone}`}>
            <dt className="min-w-0 flex-1 wrap-break-word">{label}</dt>
            <dd className="shrink-0 font-bold">
                <CurrencyText amount={amount} />
            </dd>
        </div>
    );
}

export function AllocationSheet({
    isOpen,
    onClose,
    categoryId,
    details,
    members,
    categories,
    profiles,
    allocations,
    recurringItems = EMPTY_RECURRING,
    selectedMonth,
    readOnly = false,
    onOpenEditor,
    onSaved,
}: AllocationSheetProps) {
    const savePlan = useSaveBudgetPlan();
    const titleId = useId();
    const [texts, setTexts] = useState<Record<string, string>>({});
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Amounts already saved this time, so a retry skips them
    const savedRef = useRef<Record<string, number>>({});

    const detail = details.find((d) => d.category_id === categoryId);
    const category =
        detail?.category ?? categories.find((c) => c.id === categoryId);
    const name = category?.name || "Category";
    const isBuffer = isBufferCategory(category);
    const isSpendable = isSpendableCategory(category);

    const people = useMemo(
        () =>
            members.flatMap((member) => {
                const profile = profiles.find((p) => p.owner_id === member.id);
                const own = allocations.filter(
                    (a) => a.profile_id === profile?.id,
                );
                const scoped = filterCategoriesForMember(categories, member.id);
                // No saved plan yet: only the full editor can create one
                if (
                    !profile ||
                    own.length === 0 ||
                    !scoped.some((c) => c.id === categoryId)
                ) {
                    return [];
                }
                const { pool, taxes, insurance } = getPlanPool(
                    profile,
                    recurringItems,
                    selectedMonth,
                );
                const plan = getAllocationPlan(pool, scoped, own);
                return [
                    {
                        member,
                        profile,
                        own,
                        scoped,
                        taxes,
                        insurance,
                        plan,
                        initial:
                            Math.round(
                                pool * (plan.fractions[categoryId] || 0) * 100,
                            ) / 100,
                    },
                ];
            }),
        [
            members,
            profiles,
            allocations,
            categories,
            categoryId,
            recurringItems,
            selectedMonth,
        ],
    );

    const editors = people
        .filter((p) => p.plan.bufferId)
        .map((person) => {
            const id = person.member.id;
            const text = texts[id] ?? amountText(person.initial);
            const amount =
                Math.round(Math.max(0, parseFloat(text) || 0) * 100) / 100;
            const isChanged = texts[id] !== undefined && amount !== person.initial;
            const change = changeAllocation(person.plan, categoryId, amount);
            return {
                ...person,
                text,
                amount,
                isChanged,
                change,
                isTooHigh: isChanged && change.exceeds,
            };
        });

    const canEdit = !readOnly && !isBuffer;
    const showSteppers = canEdit && editors.length > 0;
    const isDirty = showSteppers && editors.some((e) => e.isChanged);
    const isInvalid = editors.some((e) => e.isTooHigh);

    const setText = (memberId: string, value: string) => {
        setError(null);
        setTexts((prev) => ({ ...prev, [memberId]: value }));
    };

    const openEditor = (memberId?: string) => {
        onClose();
        onOpenEditor(memberId);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving || isInvalid) return;
        const pending = editors.filter(
            (p) => p.isChanged && savedRef.current[p.member.id] !== p.amount,
        );
        if (pending.length === 0) {
            onClose();
            return;
        }
        setIsSaving(true);
        setError(null);
        try {
            for (const p of pending) {
                await savePlan({
                    profile: p.profile,
                    allocations: buildPlanAllocations(
                        p.profile.id,
                        p.scoped,
                        p.own,
                        (id) => p.change.fractions[id] ?? 0,
                    ),
                    taxes: p.taxes,
                    insurance: p.insurance,
                    selectedMonth,
                });
                savedRef.current[p.member.id] = p.amount;
            }
            feedback.routine("save");
            onSaved?.();
            onClose();
        } catch (err: unknown) {
            console.error("Failed to save allocation:", err);
            setError(
                err instanceof Error && err.message
                    ? err.message
                    : "Please try again.",
            );
        } finally {
            setIsSaving(false);
        }
    };

    const { absorption, views } = useMemo(
        () => computeSpendableCategoryViews(details),
        [details],
    );
    const view = views[categoryId];
    const spent = detail?.actualSpent || 0;
    // Follows the amounts being edited; what Buffer covers is only known once saved
    const remaining =
        (view?.remaining ?? 0) +
        (isDirty
            ? editors.reduce((sum, e) => sum + e.amount - e.initial, 0)
            : 0);

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            isDirty={isDirty}
            maxWidth="max-w-sm"
            ariaLabelledBy={titleId}
            data-testid="allocation-sheet"
        >
            <ModalHeader
                id={titleId}
                title={
                    <span className="line-clamp-2 whitespace-normal wrap-break-word">
                        {name}
                    </span>
                }
                onClose={onClose}
            />
            <form
                onSubmit={handleSubmit}
                noValidate
                className="flex min-h-0 flex-1 flex-col"
            >
                <ModalBody>
                    {error && (
                        <Alert variant="danger" title="Couldn't save">
                            {error}
                        </Alert>
                    )}

                    {showSteppers &&
                        editors.map((p) => {
                            const memberId = p.member.id;
                            const label =
                                editors.length > 1
                                    ? `${p.member.display_name}'s amount`
                                    : "Amount";
                            const step = (direction: 1 | -1) =>
                                setText(
                                    memberId,
                                    amountText(
                                        stepAllocation(
                                            p.amount,
                                            direction,
                                            p.change.max,
                                        ),
                                    ),
                                );
                            return (
                                <div
                                    key={memberId}
                                    data-testid={`allocation-editor-${memberId}`}
                                    className="space-y-2"
                                >
                                    {editors.length > 1 && (
                                        <div className="flex items-center gap-2 text-sm font-bold text-(--text-ink)">
                                            <AvatarDot
                                                member={p.member}
                                                members={members}
                                                size="sm"
                                            />
                                            <span className="min-w-0 truncate">
                                                {p.member.display_name}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex items-center gap-2.5">
                                        <Button
                                            variant="secondary"
                                            size="icon-md"
                                            aria-label={`Decrease ${label}`}
                                            disabled={
                                                isSaving || p.amount <= 0
                                            }
                                            onClick={() => step(-1)}
                                        >
                                            <Minus className="h-4 w-4" />
                                        </Button>
                                        <div className="min-w-0 flex-1">
                                            <CurrencyInput
                                                aria-label={label}
                                                currencySymbol={getCurrencySymbol()}
                                                min="0"
                                                value={p.text}
                                                disabled={isSaving}
                                                aria-invalid={p.isTooHigh}
                                                onChange={(e) =>
                                                    setText(
                                                        memberId,
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <Button
                                            variant="secondary"
                                            size="icon-md"
                                            aria-label={`Increase ${label}`}
                                            disabled={
                                                isSaving ||
                                                p.amount >= p.change.max
                                            }
                                            onClick={() => step(1)}
                                        >
                                            <Plus className="h-4 w-4" />
                                        </Button>
                                    </div>
                                    <div
                                        aria-live="polite"
                                        className="flex items-center justify-between gap-3 text-sm text-(--text-muted)"
                                    >
                                        <span>Buffer</span>
                                        <span
                                            className={`font-bold ${p.isTooHigh ? "text-rose-600 dark:text-rose-400" : "text-(--text-ink)"}`}
                                        >
                                            {p.isTooHigh ? (
                                                <>
                                                    <CurrencyText
                                                        amount={
                                                            p.amount -
                                                            p.change.max
                                                        }
                                                    />{" "}
                                                    short
                                                </>
                                            ) : (
                                                <CurrencyText
                                                    amount={p.change.buffer}
                                                />
                                            )}
                                        </span>
                                    </div>
                                    {p.amount >= p.change.max && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="-ml-3 min-h-11 text-(--text-ink) underline"
                                            onClick={() => openEditor(memberId)}
                                        >
                                            Move from another category
                                        </Button>
                                    )}
                                </div>
                            );
                        })}

                    {canEdit && editors.length === 0 && (
                        <div className="flex items-center justify-between gap-3">
                            <p className="min-w-0 flex-1 text-sm text-(--text-muted)">
                                {people.length > 0
                                    ? "Add a Buffer category to change this here."
                                    : "Set up a budget first."}
                            </p>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="min-h-11 shrink-0"
                                onClick={() =>
                                    openEditor(
                                        people[0]?.member.id ?? members[0]?.id,
                                    )
                                }
                            >
                                Edit Budget
                            </Button>
                        </div>
                    )}

                    <dl
                        className={`space-y-1.5 text-sm text-(--text-muted) empty:hidden ${
                            canEdit
                                ? "border-t-2 border-(--border-subtle) pt-3"
                                : ""
                        }`}
                    >
                        {!showSteppers && (
                            <DetailRow
                                label="Budget"
                                amount={detail?.allocated_amount || 0}
                            />
                        )}
                        {isSpendable ? (
                            <DetailRow label="Spent" amount={spent} />
                        ) : (
                            spent > 0 && (
                                <DetailRow label="Funded" amount={spent} />
                            )
                        )}
                        {detail?.recurringItems?.map((item) => (
                            <DetailRow
                                key={item.id}
                                label={`${item.name} (recurring)`}
                                amount={getRecurringMonthlyShare(
                                    item,
                                    // One person's view counts half of joint items
                                    members.length === 1
                                        ? members[0].id
                                        : undefined,
                                )}
                                tone="pl-3 text-xs"
                            />
                        ))}
                        {isBuffer &&
                            absorption.cushionBreakdown.map((item) => (
                                <DetailRow
                                    key={item.categoryId}
                                    label={`Covering ${item.categoryName}`}
                                    amount={item.absorbedAmount}
                                />
                            ))}
                        {!isBuffer && !isDirty && (view?.absorbed ?? 0) > 0 && (
                            <DetailRow
                                label="Covered by Buffer"
                                amount={view.absorbed}
                                tone="text-emerald-700 dark:text-emerald-300"
                            />
                        )}
                        {!isBuffer &&
                            !isDirty &&
                            absorption.hasBuffer &&
                            (view?.uncovered ?? 0) > 0 && (
                                <DetailRow
                                    label="Not covered"
                                    amount={view.uncovered}
                                    tone="text-rose-600 dark:text-rose-400"
                                />
                            )}
                        {isSpendable && (
                            <DetailRow
                                label={remaining < 0 ? "Over" : "Left"}
                                amount={Math.abs(remaining)}
                                tone={
                                    remaining < 0
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-(--text-ink)"
                                }
                            />
                        )}
                    </dl>
                </ModalBody>
                {showSteppers && (
                    <ModalFooter>
                        <Button
                            type="submit"
                            isLoading={isSaving}
                            disabled={isInvalid}
                            className="min-h-11 w-full"
                        >
                            Done
                        </Button>
                    </ModalFooter>
                )}
            </form>
        </AnimatedModal>
    );
}

export default AllocationSheet;
