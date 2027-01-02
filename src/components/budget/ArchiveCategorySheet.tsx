/**
 * ArchiveCategorySheet: what archiving a category changes, before doing it.
 * Two whole-budget bars (now and after), the two shares that move, and a new
 * category for any recurring items that used it.
 */

import { useId, useState } from "react";
import { useCategoryArchivePlan } from "../../hooks/useCategoryArchivePlan";
import { useArchiveCategoryMutation } from "../../hooks/finance/categories";
import {
    CATEGORY_ACTION_MESSAGES,
    type ArchiveShare,
} from "../../lib/categoryArchivePlan";
import { getActiveArchive, isBufferName } from "../../lib/categoryArchives";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { MONTH_NAMES_FULL } from "../../lib/dateUtils";
import { feedback } from "../../lib/delight/feedback";
import { formatShare } from "../../lib/shareSteps";
import type { Category, HouseholdMember } from "../../types/finance";
import { Alert } from "../ui/Alert";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { Select } from "../ui/dropdown/Select";
import { categoryToSelectOption } from "../ui/dropdown/selectOptionBuilders";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { TruncatedText } from "../ui/TruncatedText";

const blockColour = (colour: string) =>
    `color-mix(in srgb, ${colour} 45%, var(--bg-card))`;

/** One whole-budget bar: category colours with icons only, never names. */
function ShareBar({
    label,
    shares,
    markedId,
}: {
    label: string;
    shares: ArchiveShare[];
    markedId: string;
}) {
    const shown = shares.filter((s) => s.percent > 0);
    const unplanned = 100 - shown.reduce((sum, s) => sum + s.percent, 0);
    return (
        <div className="space-y-1">
            <p className="text-xs font-semibold text-(--text-muted)">{label}</p>
            <div
                role="img"
                aria-label={`${label}: ${shown
                    .map((s) => `${s.category.name} ${formatShare(s.percent)}`)
                    .join(", ")}`}
                className="flex h-10 gap-0.5 overflow-hidden rounded-xl"
            >
                {shown.map(({ category, percent }) => (
                    <span
                        key={category.id}
                        data-testid={`archive-block-${category.id}`}
                        data-marked={category.id === markedId || undefined}
                        className={`@container flex basis-0 items-center justify-center overflow-hidden rounded-lg ${category.id === markedId ? "min-w-6 ring-2 ring-inset ring-(--text-ink)" : "min-w-0.5"}`}
                        style={{
                            flexGrow: percent,
                            backgroundColor: blockColour(category.color),
                        }}
                    >
                        {/* Too narrow for an icon shows none; the archived one always fits */}
                        <span className="hidden @min-[1.25rem]:flex">
                            <StickerIcon
                                icon={getCategoryIconComponent(category.icon)}
                                tint={category.color}
                                className="h-4 w-4 @min-[1.5rem]:h-5 @min-[1.5rem]:w-5"
                            />
                        </span>
                    </span>
                ))}
                {unplanned > 0.001 && (
                    <span
                        className="basis-0 rounded-lg bg-(--meter-track)"
                        style={{ flexGrow: unplanned }}
                    />
                )}
            </div>
        </div>
    );
}

export interface ArchiveCategorySheetProps {
    isOpen: boolean;
    category: Category;
    /** The signed-in member, whose plan is being edited. */
    memberId: string;
    members: readonly HouseholdMember[];
    before: ArchiveShare[];
    after: ArchiveShare[];
    /** The editor holds changes the bars can't include. */
    hasUnsavedEdits?: boolean;
    onClose: () => void;
    onArchived: () => void | Promise<void>;
}

export function ArchiveCategorySheet({
    isOpen,
    category,
    memberId,
    members,
    before,
    after,
    hasUnsavedEdits = false,
    onClose,
    onArchived,
}: ArchiveCategorySheetProps) {
    const titleId = useId();
    const archive = useArchiveCategoryMutation();
    const [replacementId, setReplacementId] = useState("");
    const [isArchiving, setIsArchiving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Held while archiving, so the sheet doesn't redraw as the data moves on
    const {
        plan: livePlan,
        error: loadError,
        retry,
    } = useCategoryArchivePlan(category.id, memberId);
    const [plan, setPlan] = useState(livePlan);
    if (!isArchiving && livePlan !== plan) setPlan(livePlan);

    const items = plan?.recurringItems ?? [];
    const isBlocked =
        !plan || Boolean(plan.problem) || (items.length > 0 && !replacementId);
    const afterLabel =
        plan && !plan.startsThisMonth
            ? `From ${MONTH_NAMES_FULL[Number(plan.fromMonth.slice(5, 7)) - 1]}`
            : "After";

    // Shared categories stay with whoever else hasn't archived them
    const keepers = category.member_id
        ? []
        : members
              .filter(
                  (m) => m.id !== memberId && !getActiveArchive(category, m.id),
              )
              .map((m) => m.display_name);

    const buffer = before.find((s) => isBufferName(s.category.name));
    const changes = [
        before.find((s) => s.category.id === category.id),
        buffer,
    ].flatMap((from) =>
        from
            ? [
                  {
                      ...from,
                      to:
                          after.find((s) => s.category.id === from.category.id)
                              ?.percent ?? 0,
                  },
              ]
            : [],
    );

    const handleArchive = async () => {
        if (isBlocked || isArchiving) return;
        setIsArchiving(true);
        setError(null);
        try {
            await archive.mutateAsync({
                category_id: category.id,
                member_id: memberId,
                ...(items.length > 0
                    ? { replacement_category_id: replacementId }
                    : {}),
            });
        } catch (err: unknown) {
            console.error("Failed to archive category:", err);
            setError(
                err instanceof Error && err.message
                    ? err.message
                    : "Please try again.",
            );
            setIsArchiving(false);
            return;
        }
        feedback.routine("save");
        await onArchived();
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            variant="side-sheet"
            isDrawerOnMobile
            ariaLabelledBy={titleId}
            data-testid="archive-category-sheet"
        >
            <ModalHeader
                id={titleId}
                title={
                    <span className="whitespace-normal wrap-break-word">
                        Archive {category.name}?
                    </span>
                }
                onClose={onClose}
            />
            <ModalBody className="space-y-3">
                {error && (
                    <Alert variant="danger" title="Couldn't archive">
                        {error}
                    </Alert>
                )}
                {!isArchiving && loadError && (
                    <QueryErrorAlert error={loadError} onRetry={retry} />
                )}
                {!isArchiving && plan?.problem && (
                    <Alert variant="warning">
                        {CATEGORY_ACTION_MESSAGES[plan.problem]}
                    </Alert>
                )}

                <ShareBar label="Now" shares={before} markedId={category.id} />
                <ShareBar
                    label={afterLabel}
                    shares={after}
                    markedId={category.id}
                />

                <ul data-testid="archive-changes" className="space-y-1.5">
                    {changes.map((change) => (
                        <li
                            key={change.category.id}
                            className="flex items-start gap-2 text-sm font-semibold text-(--text-ink)"
                        >
                            <span
                                aria-hidden="true"
                                className="mt-1 h-3.5 w-3.5 shrink-0 rounded-md"
                                style={{
                                    backgroundColor: blockColour(
                                        change.category.color,
                                    ),
                                }}
                            />
                            <span className="min-w-0 flex-1 wrap-break-word">
                                {change.category.name}
                            </span>
                            <span className="shrink-0 font-num font-bold tabular-nums">
                                {formatShare(change.percent)}{" "}
                                <span aria-hidden="true">➜</span>
                                <span className="sr-only">to</span>{" "}
                                {formatShare(change.to)}
                            </span>
                        </li>
                    ))}
                </ul>
                {hasUnsavedEdits && (
                    <p className="text-xs text-(--text-muted)">
                        Based on your saved budget.
                    </p>
                )}

                {items.length > 0 && (
                    <div className="space-y-2">
                        <p className="text-sm font-semibold text-(--text-ink)">
                            Move {items.length} recurring{" "}
                            {items.length === 1 ? "item" : "items"} to
                        </p>
                        <ul className="rounded-xl bg-(--bg-cream) px-3 py-2 text-sm text-(--text-muted)">
                            {items.map((item) => (
                                <li key={item.id} className="min-w-0">
                                    <TruncatedText text={item.name} />
                                </li>
                            ))}
                        </ul>
                        <Select
                            aria-label="New category"
                            data-testid="archive-replacement"
                            placeholder="Pick category"
                            options={(plan?.replacements ?? []).map(
                                categoryToSelectOption,
                            )}
                            value={replacementId}
                            onValueChange={setReplacementId}
                            disabled={isArchiving}
                        />
                    </div>
                )}

                {keepers.length > 0 && (
                    <Alert variant="info" title="Only for you">
                        {keepers.join(" and ")}{" "}
                        {keepers.length === 1 ? "keeps" : "keep"} using it.
                    </Alert>
                )}
            </ModalBody>
            <ModalFooter className="flex items-center gap-2">
                <Button
                    variant="secondary"
                    onClick={onClose}
                    className="flex-1"
                >
                    Cancel
                </Button>
                <Button
                    onClick={() => void handleArchive()}
                    disabled={isBlocked}
                    isLoading={isArchiving}
                    className="flex-1"
                >
                    Archive
                </Button>
            </ModalFooter>
        </AnimatedModal>
    );
}
