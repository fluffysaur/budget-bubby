/**
 * AllocationRow: one category in the Edit Budget list. Closed, it is a single
 * button showing the share and its amount, so scrolling can't change
 * anything. Tapped, it opens in place: an exact S$ box, − / slider / + in 5%
 * steps, and the ⋯ menu.
 */

import { Archive, Lock, LockOpen, Pencil, Trash2 } from "lucide-react";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatShare } from "../../lib/shareSteps";
import type { Category } from "../../types/finance";
import { ActionMenu } from "../ui/ActionMenu";
import { Button } from "../ui/Button";
import { CurrencyInput } from "../ui/CurrencyInput";
import { CurrencyText } from "../ui/CurrencyText";
import { ShareSlider } from "../ui/ShareSlider";
import { StickerChip } from "../ui/stickers/StickerChip";
import { TruncatedText } from "../ui/TruncatedText";

export interface AllocationRowProps {
    category: Category;
    /** Current allocation in percent (0-100). */
    percent: number;
    /** Live dollar equivalent of `percent` against the disposable pool. */
    dollarEquivalent: number;
    /** Exact amount typed by the user, if any. */
    dollarOverride: string | undefined;
    isOpen: boolean;
    isLocked: boolean;
    isDeleting: boolean;
    isBusy: boolean;
    onToggleOpen: (id: string) => void;
    onToggleLock: (id: string) => void;
    onPercentChange: (id: string, percent: number) => void;
    onDollarChange: (id: string, raw: string) => void;
    onEdit: (category: Category) => void;
    /** What the menu offers to take the category away, if anything. */
    removal: "archive" | "delete" | null;
    onRequestArchive: (id: string) => void;
    onRequestDelete: (id: string) => void;
    onConfirmDelete: (id: string) => void;
    onCancelDelete: () => void;
}

export function AllocationRow({
    category: cat,
    percent,
    dollarEquivalent,
    dollarOverride,
    isOpen,
    isLocked,
    isDeleting,
    isBusy,
    onToggleOpen,
    onToggleLock,
    onPercentChange,
    onDollarChange,
    onEdit,
    removal,
    onRequestArchive,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
}: AllocationRowProps) {
    return (
        <div
            data-testid={`alloc-row-${cat.id}`}
            data-tap-row
            data-keypad-row
            data-open={isOpen}
            className={isOpen ? "bg-(--selected-light)" : ""}
        >
            <div className="flex items-center">
                <button
                    type="button"
                    data-testid={`alloc-open-${cat.id}`}
                    aria-expanded={isOpen}
                    onClick={() => onToggleOpen(cat.id)}
                    className={`flex min-h-15 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 pl-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--peony) ${isOpen ? "pr-2" : "pr-3 hover:bg-(--bg-cream)"}`}
                >
                    <StickerChip
                        icon={getCategoryIconComponent(cat.icon)}
                        tint={cat.color}
                        className="h-9 w-9"
                        iconClassName="h-6 w-6"
                    />
                    <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                            <span
                                className={`min-w-0 text-sm font-semibold text-(--text-ink) ${isOpen ? "line-clamp-2 wrap-break-word" : "truncate"}`}
                            >
                                {cat.name}
                            </span>
                            {isLocked && (
                                <Lock
                                    role="img"
                                    aria-label="Locked"
                                    className="h-3.5 w-3.5 shrink-0 text-(--text-muted)"
                                    strokeWidth={2.5}
                                />
                            )}
                        </span>
                        {!isOpen && (
                            <CurrencyText
                                amount={dollarEquivalent}
                                className="block text-xs font-medium"
                                tone="muted"
                            />
                        )}
                    </span>
                    {!isOpen && (
                        <span className="shrink-0 font-num text-base font-bold text-(--text-ink)">
                            {formatShare(percent)}
                        </span>
                    )}
                </button>
                {isOpen && (
                    <>
                        <div className="w-30 shrink-0">
                            <CurrencyInput
                                id={`cat-dollar-input-${cat.id}`}
                                data-testid={`cat-dollar-input-${cat.id}`}
                                data-keypad-title="Exact amount"
                                sizeVariant="sm"
                                value={
                                    dollarOverride ?? String(dollarEquivalent)
                                }
                                onValueChange={(v) => onDollarChange(cat.id, v)}
                                aria-label={`${cat.name} amount`}
                            />
                        </div>
                        <ActionMenu
                            ariaLabel="Category actions"
                            data-testid={`cat-menu-${cat.id}`}
                            disabled={isBusy}
                            items={[
                                {
                                    id: "lock",
                                    label: isLocked ? "Unlock" : "Lock",
                                    icon: isLocked ? (
                                        <LockOpen className="h-4 w-4" />
                                    ) : (
                                        <Lock className="h-4 w-4" />
                                    ),
                                    onSelect: () => onToggleLock(cat.id),
                                },
                                {
                                    id: "edit",
                                    label: "Edit",
                                    icon: <Pencil className="h-4 w-4" />,
                                    onSelect: () => onEdit(cat),
                                },
                                ...(removal === "archive"
                                    ? [
                                          {
                                              id: "archive",
                                              label: "Archive",
                                              icon: (
                                                  <Archive className="h-4 w-4" />
                                              ),
                                              onSelect: () =>
                                                  onRequestArchive(cat.id),
                                          },
                                      ]
                                    : []),
                                ...(removal === "delete"
                                    ? [
                                          {
                                              id: "delete",
                                              label: "Delete",
                                              icon: (
                                                  <Trash2 className="h-4 w-4" />
                                              ),
                                              destructive: true,
                                              onSelect: () =>
                                                  onRequestDelete(cat.id),
                                          },
                                      ]
                                    : []),
                            ]}
                        />
                    </>
                )}
            </div>

            {isOpen && isDeleting && (
                <div className="flex items-center justify-end gap-2 px-3 pb-3">
                    <span className="min-w-0 flex-1 text-xs font-medium text-(--text-muted)">
                        <TruncatedText text={`Delete ${cat.name}?`} />
                    </span>
                    <Button
                        variant="danger"
                        size="sm"
                        onClick={() => onConfirmDelete(cat.id)}
                        disabled={isBusy}
                    >
                        Delete
                    </Button>
                    <Button variant="secondary" size="sm" onClick={onCancelDelete}>
                        Cancel
                    </Button>
                </div>
            )}
            {isOpen && !isDeleting && (
                <ShareSlider
                    label={`${cat.name} share`}
                    data-testid={`slider-${cat.id}`}
                    value={percent}
                    tint={cat.color}
                    onValueChange={(v) => onPercentChange(cat.id, v)}
                    className="px-3 pb-3"
                />
            )}
        </div>
    );
}

export interface BufferRowProps {
    category: Category;
    percent: number;
    dollarEquivalent: number;
}

/** Buffer is the derived remainder: a quiet, read-only last row. */
export function BufferRow({
    category: cat,
    percent,
    dollarEquivalent,
}: BufferRowProps) {
    return (
        <div
            data-testid={`alloc-row-${cat.id}`}
            data-tap-row
            className="flex min-h-15 items-center gap-3 bg-(--bg-cream)/50 px-3 py-2"
        >
            <StickerChip
                icon={getCategoryIconComponent(cat.icon)}
                tint={cat.color}
                className="h-9 w-9"
                iconClassName="h-6 w-6"
            />
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-(--text-ink)">
                    {cat.name}
                </span>
                <span className="block text-xs font-medium text-(--text-muted)">
                    <CurrencyText amount={dollarEquivalent} tone="muted" /> left
                    over
                </span>
            </span>
            <span
                data-testid="buffer-value"
                className="shrink-0 font-num text-base font-bold text-(--text-ink)"
            >
                {formatShare(percent)}
            </span>
        </div>
    );
}
