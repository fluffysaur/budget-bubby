import React from "react";
import { Shield } from "lucide-react";
import { MeterBar } from "../ui";
import { CurrencyText } from "../ui/CurrencyText";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import type { SpendableCategoryStatus } from "../../lib/financialFormulas";

export interface CategoryMeterCardProps {
    id: string;
    name: string;
    color: string;
    icon?: string;
    remaining: number;
    pct: number;
    status?: SpendableCategoryStatus;
    ownerName?: string;
    /** Opens the category's detail, which also shows a cut-off name in full. */
    onSelect?: (id: string) => void;
    /** Sizing from the row it sits in. */
    className?: string;
}

const CARD_CLASS =
    "flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-[20px] border border-(--border-slab) bg-(--bg-card) p-2.5 text-left shadow-slab sm:gap-2 sm:p-3.5";

export const CategoryMeterCard = React.memo(function CategoryMeterCard({
    id,
    name,
    color,
    icon,
    remaining,
    pct,
    status = "normal",
    ownerName,
    onSelect,
    className = "",
}: CategoryMeterCardProps) {
    const isCovered = status === "covered";
    const showShield = isCovered || status === "partially_covered";
    const isWarning =
        status === "buffer_depleted" || (remaining < 0 && !isCovered);

    const content = (
        <>
            <span className="flex w-full min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
                {icon ? (
                    <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl sm:h-8 sm:w-8"
                        style={{
                            backgroundColor: `color-mix(in srgb, ${color} 16%, var(--bg-card))`,
                        }}
                    >
                        <StickerIcon
                            icon={getCategoryIconComponent(icon)}
                            tint={color}
                            className="h-4.5 w-4.5 sm:h-5 sm:w-5"
                        />
                    </span>
                ) : (
                    <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                    />
                )}
                <span className="w-full min-w-0 truncate text-xs font-medium text-(--text-muted) sm:flex-1">
                    {name}
                </span>
            </span>
            {ownerName && (
                <span className="w-full truncate text-2xs font-medium text-(--text-muted)">
                    {ownerName}
                </span>
            )}
            <span
                data-testid="category-meter-amount"
                className={`mt-auto flex w-full min-w-0 items-center gap-1 ${
                    isWarning ? "text-(--tone-over-text)" : "text-(--text-ink)"
                }`}
            >
                <CurrencyText
                    amount={remaining}
                    size="sm"
                    className="block min-w-0 truncate"
                />
                {showShield && (
                    <Shield
                        className="h-3 w-3 shrink-0 text-(--text-muted)"
                        role="img"
                        aria-label={
                            isCovered
                                ? "Covered by Buffer"
                                : "Partly covered by Buffer"
                        }
                        data-testid="covered-by-buffer"
                    />
                )}
            </span>
            <span className="block w-full">
                <MeterBar
                    value={pct}
                    max={100}
                    size="sm"
                    aria-label={`${name} progress`}
                />
            </span>
        </>
    );

    if (!onSelect)
        return <div className={`${CARD_CLASS} ${className}`}>{content}</div>;
    return (
        <button
            type="button"
            onClick={() => onSelect(id)}
            className={`${CARD_CLASS} ${className} cursor-pointer transition-press active:scale-[0.97]`}
        >
            {content}
        </button>
    );
});

export default CategoryMeterCard;
