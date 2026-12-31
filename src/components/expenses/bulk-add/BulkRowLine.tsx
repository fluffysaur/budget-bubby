import { memo } from "react";
import {
    firstRowIssue,
    formatRowAmount,
    isRowBlank,
    validateRow,
} from "../../../lib/bulkAddRows";
import type { BulkRow, RateOverrides } from "../../../lib/bulkAddRows";
import type { Category, SavingsGoal } from "../../../types/finance";
import { RowCategoryIcon } from "./RowCategoryIcon";

interface BulkRowLineProps {
    row: BulkRow;
    index: number;
    categories: Category[];
    goals: SavingsGoal[];
    rateOverrides: RateOverrides;
    onActivate: (rowId: string) => void;
    disabled?: boolean;
}

/** Phone: a finished row folded into one line. Tap to edit it again. */
export const BulkRowLine = memo(function BulkRowLine({
    row,
    index,
    categories,
    goals,
    rateOverrides,
    onActivate,
    disabled,
}: BulkRowLineProps) {
    const blank = isRowBlank(row);
    const issue = blank
        ? null
        : firstRowIssue(validateRow(row, { rateOverrides }));
    const amount = formatRowAmount(row);

    return (
        <li role="group" aria-label={`Row ${index + 1}`} data-tap-row>
            <button
                type="button"
                disabled={disabled}
                onClick={() => onActivate(row.id)}
                aria-label={`Edit row ${index + 1}`}
                className="flex min-h-15 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-(--bg-cream) disabled:opacity-50"
            >
                <RowCategoryIcon
                    row={row}
                    categories={categories}
                    goals={goals}
                />
                {/* Plain truncation: TruncatedText would swallow the tap. */}
                <span
                    className={`min-w-0 flex-1 truncate text-sm font-semibold ${
                        row.item.trim()
                            ? "text-(--text-ink)"
                            : "text-(--text-faint)"
                    }`}
                >
                    {row.item.trim() ||
                        (blank ? "New expense" : "No description")}
                </span>
                {issue ? (
                    <span className="shrink-0 text-xs font-semibold text-(--accent-coral)">
                        {issue}
                    </span>
                ) : (
                    <span
                        className={`shrink-0 text-sm ${amount ? "font-num font-bold text-(--text-ink)" : "font-medium text-(--text-muted)"}`}
                    >
                        {amount || "Tap to start"}
                    </span>
                )}
            </button>
        </li>
    );
});
