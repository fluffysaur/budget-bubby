import React from "react";
import { Shield } from "lucide-react";
import { MeterBar } from "../ui";
import { CurrencyText } from "../ui/CurrencyText";
import { SpentOfBudget } from "../ui/SpentOfBudget";
import { StickerChip } from "../ui/stickers/StickerChip";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatLeft } from "../../lib/currency";
import type { SpendableCategoryStatus } from "../../lib/financialFormulas";

export interface CategoryMeterCardProps {
    id: string;
    name: string;
    color: string;
    icon?: string;
    /** Spent, plus for Buffer what it covered, so it matches the meter. */
    used: number;
    allocated: number;
    remaining: number;
    pct: number;
    status?: SpendableCategoryStatus;
    ownerName?: string;
    /** Opens the category's detail, which also shows a cut-off name in full. */
    onSelect?: (id: string) => void;
    /** Placement in the grid it sits in. */
    className?: string;
}

const CARD_CLASS =
    "flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-[22px] border border-(--border-slab) bg-(--bg-card) p-3 text-left shadow-slab sm:p-3.5";

export const CategoryMeterCard = React.memo(function CategoryMeterCard({
    id,
    name,
    color,
    icon,
    used,
    allocated,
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

    const { figure, word } = formatLeft(remaining);

    const content = (
        <>
            <span className="flex w-full min-w-0 items-center gap-2">
                {icon ? (
                    <StickerChip
                        icon={getCategoryIconComponent(icon)}
                        tint={color}
                        className="h-8 w-8"
                        iconClassName="h-5 w-5"
                    />
                ) : (
                    <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                    />
                )}
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-(--text-muted)">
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
                    formatted={figure}
                    size="sm"
                    className="block min-w-0 truncate"
                />{" "}
                <span className="shrink-0 text-2xs font-medium text-(--text-muted)">
                    {word}
                </span>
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
            <SpentOfBudget spent={used} budget={allocated} className="w-full" />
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
