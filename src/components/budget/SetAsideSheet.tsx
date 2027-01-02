/**
 * SetAsideSheet: one set-aside item. Log what is left in one tap, log another
 * amount, or tap the monthly amount to change it.
 */

import { useId, useMemo, useState } from "react";
import {
    useBaseAllocationsQuery,
    useBaseProfilesQuery,
    useRecurringItemsQuery,
} from "../../hooks/finance/budget";
import { usePlanEditors } from "../../hooks/usePlanEditors";
import { getActiveArchive } from "../../lib/categoryArchives";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import type { SetAsideTarget } from "../../lib/openSetAside";
import { formatShortMonth } from "../../lib/dateUtils";
import { formatShare } from "../../lib/shareSteps";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    HouseholdMember,
    RecurringItem,
} from "../../types/finance";
import { Alert } from "../ui/Alert";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { SetAsideJar } from "./SetAsideJar";
import { ShareEditor } from "./ShareEditor";

const NO_PROFILES: BaseBudgetProfile[] = [];
const NO_ALLOCATIONS: BaseProfileAllocation[] = [];
const NO_RECURRING: RecurringItem[] = [];

export interface SetAsideSheetProps {
    isOpen: boolean;
    target: SetAsideTarget;
    members: readonly HouseholdMember[];
    categories: Category[];
    onClose: () => void;
    /** Logs what is left. Rejects when it can't be saved. */
    onLog: (target: SetAsideTarget) => Promise<void>;
    /** Opens Add Expense for this item. */
    onOtherAmount: (target: SetAsideTarget) => void;
    /** Opens the month's entries for this item. */
    onSeeEntries: (target: SetAsideTarget) => void;
}

export function SetAsideSheet({
    isOpen,
    target,
    members,
    categories,
    onClose,
    onLog,
    onOtherAmount,
    onSeeEntries,
}: SetAsideSheetProps) {
    const { item, ownerId, month, readOnly } = target;
    const titleId = useId();
    const [isLogging, setIsLogging] = useState(false);
    const [logError, setLogError] = useState<string | null>(null);
    const [isEditing, setIsEditing] = useState(false);

    const { data: profiles } = useBaseProfilesQuery();
    const { data: allocations } = useBaseAllocationsQuery();
    const { data: recurringItems } = useRecurringItemsQuery();
    const owner = members.find((m) => m.id === ownerId);
    const planMembers = useMemo(() => (owner ? [owner] : []), [owner]);
    const {
        editors,
        setText,
        setPercent,
        save,
        isSaving,
        error: saveError,
        isDirty,
        isInvalid,
    } = usePlanEditors({
        categoryId: item.categoryId,
        members: planMembers,
        categories,
        profiles: profiles ?? NO_PROFILES,
        allocations: allocations ?? NO_ALLOCATIONS,
        recurringItems: recurringItems ?? NO_RECURRING,
        selectedMonth: month,
    });
    const editor = editors[0];
    // Archived from a later month: this month keeps its amount, but it is fixed
    const category = categories.find((c) => c.id === item.categoryId);
    const archivedFrom =
        category && getActiveArchive(category, ownerId)?.from_month;
    const monthly = editor?.isChanged ? editor.amount : item.target;

    const handleLog = async () => {
        if (isLogging) return;
        setIsLogging(true);
        setLogError(null);
        try {
            await onLog(target);
            onClose();
        } catch (err: unknown) {
            setLogError(
                err instanceof Error && err.message
                    ? err.message
                    : "Please try again.",
            );
        } finally {
            setIsLogging(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving || isInvalid) return;
        if (isDirty && !(await save())) return;
        onClose();
    };

    const error = logError ?? saveError;
    // Save the new amount first, so what is left to log is never in doubt
    const isBusy = isLogging || isSaving || isDirty;

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            isDirty={isDirty}
            variant="side-sheet"
            isDrawerOnMobile
            ariaLabelledBy={titleId}
            data-testid="set-aside-sheet"
        >
            <ModalHeader
                id={titleId}
                title={
                    <span className="line-clamp-2 whitespace-normal wrap-break-word">
                        {item.name}
                    </span>
                }
                subtitle={members.length > 1 ? owner?.display_name : undefined}
                icon={
                    <StickerIcon
                        icon={getCategoryIconComponent(item.icon)}
                        tint={item.color}
                    />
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

                    <div className="flex items-center justify-center gap-5 py-2">
                        <SetAsideJar
                            value={item.saved}
                            max={monthly}
                            className="scale-150"
                        />
                        <p
                            data-testid="set-aside-progress"
                            className="min-w-0 text-sm font-medium text-(--text-muted)"
                        >
                            <CurrencyText
                                amount={item.saved}
                                className="block text-2xl font-extrabold text-(--text-ink)"
                            />
                            of{" "}
                            <CurrencyText
                                amount={monthly}
                                className="font-semibold"
                            />{" "}
                            set aside
                        </p>
                    </div>

                    <div className="space-y-2">
                        {item.isDone ? (
                            <>
                                <Button
                                    variant="primary"
                                    size="lg"
                                    className="w-full"
                                    disabled={isBusy}
                                    onClick={() => onOtherAmount(target)}
                                >
                                    Log More
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="lg"
                                    className="w-full"
                                    onClick={() => onSeeEntries(target)}
                                >
                                    See Entries
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button
                                    variant="primary"
                                    size="lg"
                                    className="w-full"
                                    isLoading={isLogging}
                                    disabled={isBusy}
                                    onClick={() => void handleLog()}
                                >
                                    <span>
                                        Log{" "}
                                        <CurrencyText
                                            amount={Math.max(
                                                0,
                                                monthly - item.saved,
                                            )}
                                        />
                                    </span>
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="lg"
                                    className="w-full"
                                    disabled={isBusy}
                                    onClick={() => onOtherAmount(target)}
                                >
                                    Other Amount
                                </Button>
                            </>
                        )}
                    </div>

                    {editor && isEditing ? (
                        <ShareEditor
                            editor={editor}
                            heading="Monthly amount"
                            label="Monthly amount"
                            tint={item.color}
                            disabled={isSaving}
                            onText={(v) => setText(ownerId, v)}
                            onPercent={(v) => setPercent(ownerId, v)}
                        />
                    ) : (
                        <button
                            type="button"
                            disabled={!editor || readOnly}
                            onClick={() => setIsEditing(true)}
                            className="flex min-h-15 w-full items-center gap-3 rounded-[22px] border border-(--border-slab) bg-(--bg-card) px-3 py-2 text-left shadow-slab transition-press enabled:cursor-pointer enabled:hover:bg-(--bg-cream) enabled:active:scale-[0.99]"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-(--text-ink)">
                                    Monthly amount
                                </span>
                                {editor && !readOnly && (
                                    <span className="block text-xs font-medium text-(--text-muted)">
                                        Tap to edit
                                    </span>
                                )}
                                {archivedFrom && archivedFrom > month && (
                                    <span className="block text-xs font-medium text-(--text-muted)">
                                        Archived from{" "}
                                        {formatShortMonth(archivedFrom)}
                                    </span>
                                )}
                            </span>
                            <span className="shrink-0 text-right">
                                {editor && !readOnly && (
                                    <span className="block font-num text-base font-bold text-(--text-ink)">
                                        {formatShare(editor.percent)}
                                    </span>
                                )}
                                <CurrencyText
                                    amount={item.target}
                                    className="block text-xs font-medium"
                                    tone="muted"
                                />
                            </span>
                        </button>
                    )}
                </ModalBody>
                {isEditing && (
                    <ModalFooter>
                        <Button
                            size="lg"
                            type="submit"
                            isLoading={isSaving}
                            disabled={isInvalid || !isDirty}
                            className="w-full"
                        >
                            Save
                        </Button>
                    </ModalFooter>
                )}
            </form>
        </AnimatedModal>
    );
}

export default SetAsideSheet;
