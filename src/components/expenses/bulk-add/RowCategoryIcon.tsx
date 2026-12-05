import { createElement } from "react";
import { Tag } from "lucide-react";
import { getCategoryIconComponent } from "../../../lib/categoryPresets";
import type { BulkRow } from "../../../lib/bulkAddRows";
import type { Category, SavingsGoal } from "../../../types/finance";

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
    ) : (
        createElement(
            category ? getCategoryIconComponent(category.icon) : Tag,
            {
                className: "h-4 w-4",
                style: category ? { color: category.color } : undefined,
                strokeWidth: 2.5,
            },
        )
    );
    if (bare) return <span aria-hidden="true">{glyph}</span>;

    return (
        <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 ${
                goal || category
                    ? "border-(--border-ink) bg-(--bg-canvas)"
                    : "border-dashed border-(--border-subtle) text-(--text-faint)"
            }`}
        >
            {glyph}
        </span>
    );
}
