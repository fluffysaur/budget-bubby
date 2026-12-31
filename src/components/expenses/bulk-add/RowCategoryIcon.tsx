import { Tag } from "lucide-react";
import { getCategoryIconComponent } from "../../../lib/categoryPresets";
import type { BulkRow } from "../../../lib/bulkAddRows";
import type { Category, SavingsGoal } from "../../../types/finance";
import { StickerIcon } from "../../ui/stickers/StickerIcon";
import { stickerWash } from "../../../lib/stickerWash";

interface RowCategoryIconProps {
    row: BulkRow;
    categories: Category[];
    goals: SavingsGoal[];
    /** Glyph only, for slots that draw their own box. */
    bare?: boolean;
}

/** The row's goal emoji or category icon; a muted tag when unset. */
export function RowCategoryIcon({
    row,
    categories,
    goals,
    bare,
}: RowCategoryIconProps) {
    const goal = row.goalId ? goals.find((g) => g.id === row.goalId) : null;
    const category =
        !goal && row.categoryId
            ? categories.find((c) => c.id === row.categoryId)
            : null;
    const glyph = goal ? (
        <span className="text-sm leading-none">{goal.emoji || "🎯"}</span>
    ) : category ? (
        <StickerIcon
            icon={getCategoryIconComponent(category.icon)}
            tint={category.color}
            className={bare ? "h-5 w-5" : "h-6 w-6"}
        />
    ) : (
        <Tag className="h-4 w-4" strokeWidth={2.5} />
    );
    if (bare) return <span aria-hidden="true">{glyph}</span>;

    return (
        <span
            aria-hidden="true"
            style={stickerWash(category?.color)}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                category
                    ? "border-transparent"
                    : goal
                      ? "border-transparent bg-(--bg-canvas)"
                      : "border-dashed border-(--border-subtle) text-(--text-faint)"
            }`}
        >
            {glyph}
        </span>
    );
}
