/**
 * AllocationRow: one category in the Edit Budget allocations list.
 * Line 1: lock, colour dot, name, alternate unit, ONE input in the active
 * unit, actions menu. Line 2: full-width slider (or an inline delete confirm).
 */

import { Lock, Unlock, Pencil, Trash2 } from "lucide-react";
import { ActionMenu } from "../ui/ActionMenu";
import { Button } from "../ui/Button";
import { CurrencyInput } from "../ui/CurrencyInput";
import { CurrencyText } from "../ui/CurrencyText";
import { Input } from "../ui/Input";
import { RangeSlider } from "../ui/RangeSlider";
import { TruncatedText } from "../ui/TruncatedText";
import type { AllocationUnit } from "../../lib/allocationUnitPref";
import type { Category } from "../../types/finance";

export interface AllocationRowProps {
    category: Category;
    unit: AllocationUnit;
    /** Current allocation in percent (0-100). */
    percent: number;
    /** Percent as stored in state (may be "" or a raw string). */
    percentValue: string | undefined;
    /** Live dollar equivalent of `percent` against the disposable pool. */
    dollarEquivalent: number;
    /** Explicit dollar override typed by the user, if any. */
    dollarOverride: string | undefined;
    /** Raw text while typing in the % field (e.g. "$300"). */
    rawPercentText: string | undefined;
    isLocked: boolean;
    isDeleting: boolean;
    isBusy: boolean;
    onToggleLock: (id: string) => void;
    onPercentChange: (id: string, raw: string, isFocused?: boolean) => void;
    onPercentBlur: (id: string) => void;
    onDollarChange: (id: string, raw: string) => void;
    onEdit: (category: Category) => void;
    onRequestDelete: (id: string) => void;
    onConfirmDelete: (id: string) => void;
    onCancelDelete: () => void;
}

function formatPercentInput(
    rawText: string | undefined,
    value: string | undefined,
): string {
    if (rawText !== undefined) return rawText.replace(/%+$/, "");
    if (value === "") return "";
    if (value === undefined) return "0";
    return String(parseFloat(parseFloat(value).toFixed(2)));
}

export function AllocationRow({
    category: cat,
    unit,
    percent,
    percentValue,
    dollarEquivalent,
    dollarOverride,
    rawPercentText,
    isLocked,
    isDeleting,
    isBusy,
    onToggleLock,
    onPercentChange,
    onPercentBlur,
    onDollarChange,
    onEdit,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
}: AllocationRowProps) {
    const altLabel =
        unit === "percent" ? (
            <CurrencyText amount={dollarEquivalent} size="inline" />
        ) : (
            <span>{parseFloat(percent.toFixed(2))}%</span>
        );

    return (
        <div
            data-testid={`alloc-row-${cat.id}`}
            className="px-3 py-2 space-y-1"
        >
            <div className="flex items-center gap-2">
                <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-(--border-ink)"
                    style={{ backgroundColor: cat.color }}
                    aria-hidden="true"
                />
                <div className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="text-xs font-black text-(--text-ink)">
                        <TruncatedText text={cat.name} clickThrough />
                    </span>
                    <span className="text-2xs font-bold text-(--text-muted) tabular-nums">
                        {altLabel}
                    </span>
                </div>

                {unit === "percent" ? (
                    <div className="w-20 shrink-0">
                        <Input
                            id={`cat-alloc-${cat.id}`}
                            sizeVariant="sm"
                            mono
                            type="text"
                            inputMode="decimal"
                            placeholder="0"
                            aria-label={`${cat.name} allocation`}
                            value={formatPercentInput(
                                rawPercentText,
                                percentValue,
                            )}
                            onChange={(e) =>
                                onPercentChange(cat.id, e.target.value, true)
                            }
                            onBlur={() => onPercentBlur(cat.id)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") onPercentBlur(cat.id);
                            }}
                            className="text-right"
                            rightElement={
                                <span className="text-[11px] font-bold text-(--text-muted)">
                                    %
                                </span>
                            }
                        />
                    </div>
                ) : (
                    <div
                        data-testid={`cat-dollar-${cat.id}`}
                        className="w-28 shrink-0"
                    >
                        <CurrencyInput
                            id={`cat-dollar-input-${cat.id}`}
                            data-testid={`cat-dollar-input-${cat.id}`}
                            sizeVariant="sm"
                            step="any"
                            min="0"
                            placeholder="0"
                            value={
                                dollarOverride !== undefined
                                    ? dollarOverride
                                    : dollarEquivalent === 0
                                      ? "0"
                                      : String(dollarEquivalent)
                            }
                            onChange={(e) =>
                                onDollarChange(cat.id, e.target.value)
                            }
                            aria-label="Monthly dollar amount"
                            title={`Monthly dollar amount for ${cat.name}`}
                        />
                    </div>
                )}

                <ActionMenu
                    ariaLabel="Category actions"
                    data-testid={`cat-menu-${cat.id}`}
                    disabled={isBusy}
                    items={[
                        {
                            id: "edit",
                            label: "Edit",
                            icon: <Pencil className="h-4 w-4" />,
                            onSelect: () => onEdit(cat),
                        },
                        {
                            id: "delete",
                            label: "Delete",
                            icon: <Trash2 className="h-4 w-4" />,
                            destructive: true,
                            onSelect: () => onRequestDelete(cat.id),
                        },
                    ]}
                />
            </div>

            {isDeleting ? (
                <div className="flex items-center justify-end gap-2 pb-1">
                    <span className="min-w-0 flex-1 text-xs font-bold text-(--text-muted)">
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
                    <Button variant="ghost" size="sm" onClick={onCancelDelete}>
                        Cancel
                    </Button>
                </div>
            ) : (
                <div className="flex items-center gap-1 pb-1">
                    <button
                        type="button"
                        onClick={() => onToggleLock(cat.id)}
                        title={
                            isLocked
                                ? `Unlock ${cat.name} (locked rows stay put)`
                                : `Lock ${cat.name} (locked rows stay put)`
                        }
                        aria-label={
                            isLocked ? "Unlock category" : "Lock category"
                        }
                        aria-pressed={isLocked}
                        data-testid={`lock-${cat.id}`}
                        className={`flex min-h-11 min-w-11 -ml-2.5 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                            isLocked
                                ? "text-(--text-ink)"
                                : "text-(--text-faint) hover:text-(--text-ink)"
                        }`}
                    >
                        {isLocked ? (
                            <Lock className="h-4 w-4" />
                        ) : (
                            <Unlock className="h-4 w-4" />
                        )}
                    </button>
                    <RangeSlider
                        min="0"
                        max="100"
                        step="0.1"
                        aria-label="Allocation slider"
                        data-testid={`slider-${cat.id}`}
                        value={percent}
                        onValueChange={(v) => onPercentChange(cat.id, v)}
                        className="min-w-0 flex-1 h-1.5 bg-(--bg-cream) border border-(--border-ink) rounded-lg appearance-none cursor-pointer accent-emerald-600"
                    />
                </div>
            )}
        </div>
    );
}

export interface BufferRowProps {
    category: Category;
    unit: AllocationUnit;
    percent: number;
    dollarEquivalent: number;
}

/** Buffer is the derived remainder: a quiet, read-only last row. */
export function BufferRow({
    category: cat,
    unit,
    percent,
    dollarEquivalent,
}: BufferRowProps) {
    const pctLabel = <span>{parseFloat(percent.toFixed(2))}%</span>;
    const dollarLabel = (
        <CurrencyText amount={dollarEquivalent} size="inline" />
    );
    return (
        <div
            data-testid={`alloc-row-${cat.id}`}
            className="flex min-h-11 items-center gap-2 bg-(--bg-cream)/50 px-3 py-2"
        >
            <span
                className="h-2.5 w-2.5 rounded-full shrink-0 border border-(--border-ink)"
                style={{ backgroundColor: cat.color }}
                aria-hidden="true"
            />
            <div className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="text-xs font-bold text-(--text-muted)">
                    <TruncatedText text={cat.name} />
                </span>
                <span className="text-2xs font-bold text-(--text-faint) tabular-nums">
                    {unit === "percent" ? dollarLabel : pctLabel}
                </span>
            </div>
            <span className="shrink-0 text-2xs font-bold text-(--text-faint)">
                Remainder
            </span>
            <span
                data-testid="buffer-value"
                className="w-20 shrink-0 text-right text-xs font-bold text-(--text-ink) tabular-nums"
            >
                {unit === "percent" ? pctLabel : dollarLabel}
            </span>
            <span className="min-w-11 shrink-0" aria-hidden="true" />
        </div>
    );
}
