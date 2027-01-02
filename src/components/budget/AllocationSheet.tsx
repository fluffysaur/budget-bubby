/**
 * AllocationSheet Component
 * Opens from a budget row: how the category is doing, and its share per
 * person as a 5% slider with an exact S$ amount. Buffer absorbs each change, so the plan always
 * totals 100%. Buffer, past months and plans without a Buffer are view-only
 * here; the full editor handles the rest.
 */

import { useId, useMemo } from "react";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { AvatarDot } from "../ui/AvatarDot";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { usePlanEditors } from "../../hooks/usePlanEditors";
import {
    computeSpendableCategoryViews,
    isBufferCategory,
    isSpendableCategory,
} from "../../lib/financialFormulas";
import { getActiveArchive } from "../../lib/categoryArchives";
import { formatShortMonth } from "../../lib/dateUtils";
import { getRecurringMonthlyShare } from "../../lib/recurringItems";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    HouseholdMember,
    MonthlyBudgetCategoryDetail,
    RecurringItem,
} from "../../types/finance";
import { ShareEditor } from "./ShareEditor";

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
    const titleId = useId();
    const detail = details.find((d) => d.category_id === categoryId);
    const category =
        detail?.category ?? categories.find((c) => c.id === categoryId);
    const name = category?.name || "Category";
    const isBuffer = isBufferCategory(category);
    const isSpendable = isSpendableCategory(category);

    const {
        people,
        editors,
        setText,
        setPercent,
        save,
        isSaving,
        error,
        isDirty: hasEdits,
        isInvalid,
    } = usePlanEditors({
        categoryId,
        members,
        categories,
        profiles,
        allocations,
        recurringItems,
        selectedMonth,
    });

    const canEdit = !readOnly && !isBuffer;
    const showSteppers = canEdit && editors.length > 0;
    const isDirty = showSteppers && hasEdits;

    // Archived from next month: this month keeps it, but there is no plan to edit
    const archivedFrom =
        category && people.length === 0
            ? members.map((m) => getActiveArchive(category, m.id)?.from_month)
            : [];
    const isArchived =
        archivedFrom.length > 0 &&
        archivedFrom.every((month) => Boolean(month));

    const openEditor = (memberId?: string) => {
        onClose();
        onOpenEditor(memberId);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving || isInvalid) return;
        if (isDirty) {
            if (!(await save())) return;
            onSaved?.();
        }
        onClose();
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
            variant="side-sheet"
            isDrawerOnMobile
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
                            const isOnly = editors.length === 1;
                            return (
                                <ShareEditor
                                    key={memberId}
                                    editor={p}
                                    label={
                                        isOnly
                                            ? "Amount"
                                            : `${p.member.display_name}'s amount`
                                    }
                                    heading={
                                        isOnly ? (
                                            "Monthly amount"
                                        ) : (
                                            <>
                                                <AvatarDot
                                                    member={p.member}
                                                    members={members}
                                                    size="sm"
                                                />
                                                <span className="min-w-0 truncate">
                                                    {p.member.display_name}
                                                </span>
                                            </>
                                        )
                                    }
                                    tint={category?.color}
                                    disabled={isSaving}
                                    onText={(v) => setText(memberId, v)}
                                    onPercent={(v) => setPercent(memberId, v)}
                                    onMoveFromAnother={() =>
                                        openEditor(memberId)
                                    }
                                />
                            );
                        })}

                    {canEdit && isArchived && (
                        <p className="text-sm text-(--text-muted)">
                            Archived since {formatShortMonth(archivedFrom[0]!)}.
                        </p>
                    )}

                    {canEdit && !isArchived && editors.length === 0 && (
                        <div className="flex items-center justify-between gap-3">
                            <p className="min-w-0 flex-1 text-sm text-(--text-muted)">
                                {people.length > 0
                                    ? "Add a Buffer category to change this here."
                                    : "Set up a budget first."}
                            </p>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="shrink-0"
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
                                ? "border-t border-(--border-subtle) pt-3"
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
                                <DetailRow label="Done" amount={spent} />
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
                                tone="text-(--tone-ok-text)"
                            />
                        )}
                        {!isBuffer &&
                            !isDirty &&
                            absorption.hasBuffer &&
                            (view?.uncovered ?? 0) > 0 && (
                                <DetailRow
                                    label="Not covered"
                                    amount={view.uncovered}
                                    tone="text-(--tone-over-text)"
                                />
                            )}
                        {isSpendable && (
                            <DetailRow
                                label={remaining < 0 ? "Over" : "Left"}
                                amount={Math.abs(remaining)}
                                tone={
                                    remaining < 0
                                        ? "text-(--tone-over-text)"
                                        : "text-(--text-ink)"
                                }
                            />
                        )}
                    </dl>
                </ModalBody>
                {showSteppers && (
                    <ModalFooter>
                        <Button
                            size="lg"
                            type="submit"
                            isLoading={isSaving}
                            disabled={isInvalid}
                            className="w-full"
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
