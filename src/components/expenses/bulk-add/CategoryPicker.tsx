import { forwardRef, useMemo } from "react";
import { Select, categoryToSelectOption } from "../../ui/dropdown";
import type { SelectItem } from "../../ui/dropdown";
import {
    isLoggableCategory,
    isSpendableCategory,
} from "../../../lib/financialFormulas";
import type { BulkAction, BulkRow } from "../../../lib/bulkAddRows";
import type { Category, SavingsGoal } from "../../../types/finance";

const GOAL_PREFIX = "goal:";

interface CategoryPickerProps {
    row: BulkRow;
    index: number;
    categories: Category[];
    goals: SavingsGoal[];
    dispatch: React.Dispatch<BulkAction>;
    hasError?: boolean;
    disabled?: boolean;
    /** Borderless until hover/focus, for the desktop table. */
    quiet?: boolean;
    className?: string;
}

/**
 * The row's (guessed) category or goal. Uses Select, so it opens as a
 * bottom sheet on phones and an anchored popover on desktop: nothing in
 * the list shifts and the footer never hides it.
 */
export const CategoryPicker = forwardRef<
    HTMLButtonElement,
    CategoryPickerProps
>(function CategoryPicker(
    {
        row,
        index,
        categories,
        goals,
        dispatch,
        hasError,
        disabled,
        quiet,
        className = "",
    },
    ref,
) {
    const options = useMemo<SelectItem[]>(() => {
        // Savings is a target, not a spending bucket: never offer it.
        const loggable = categories.filter((c) => isLoggableCategory(c));
        const spendable = loggable.filter((c) => isSpendableCategory(c));
        const others = loggable.filter((c) => !isSpendableCategory(c));
        const items: SelectItem[] = [
            ...spendable.map(categoryToSelectOption),
            ...others.map(categoryToSelectOption),
        ];
        if (goals.length > 0) {
            items.push({
                label: "Goals",
                options: goals.map((g) => ({
                    value: `${GOAL_PREFIX}${g.id}`,
                    label: g.title,
                    icon: (
                        <span
                            aria-hidden="true"
                            className="flex h-6 w-6 items-center justify-center"
                        >
                            {g.emoji || "🎯"}
                        </span>
                    ),
                })),
            });
        }
        return items;
    }, [categories, goals]);

    const value = row.goalId ? `${GOAL_PREFIX}${row.goalId}` : row.categoryId;

    const quietClass = quiet
        ? "border-transparent! bg-transparent! hover:border-(--border-subtle)! focus:border-(--border-ink)!"
        : "";
    const errorClass =
        hasError && !value
            ? "border-(--accent-coral)! text-(--accent-coral)!"
            : "";

    return (
        <Select
            ref={ref}
            aria-label={`Category for row ${index + 1}`}
            value={value}
            placeholder={hasError ? "Pick category" : "Category"}
            options={options}
            disabled={disabled}
            className={`min-h-11 ${quietClass} ${errorClass}`}
            containerClassName={`min-w-0 ${className}`}
            onValueChange={(v) => {
                if (v.startsWith(GOAL_PREFIX)) {
                    dispatch({
                        type: "setGoal",
                        id: row.id,
                        goalId: v.slice(GOAL_PREFIX.length),
                    });
                } else if (v) {
                    dispatch({
                        type: "setCategory",
                        id: row.id,
                        categoryId: v,
                    });
                }
            }}
        />
    );
});
