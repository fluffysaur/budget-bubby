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
        <li role="group" aria-label={`Row ${index + 1}`}>
            <button
                type="button"
                disabled={disabled}
                onClick={() => onActivate(row.id)}
                aria-label={`Edit row ${index + 1}`}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-1.5 text-left hover:bg-(--bg-cream) active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-50"
            >
                <RowCategoryIcon
                    row={row}
                    categories={categories}
                    goals={goals}
                />
                {/* Plain truncation: TruncatedText would swallow the tap. */}
                <span
                    className={`min-w-0 flex-1 truncate text-sm font-bold ${
                        row.item.trim()
                            ? "text-(--text-ink)"
                            : "text-(--text-faint)"
                    }`}
                >
                    {row.item.trim() ||
                        (blank ? "Empty row" : "No description")}
                </span>
                {issue ? (
                    <span className="shrink-0 text-xs font-bold text-(--accent-coral)">
                        {issue}
                    </span>
                ) : (
                    amount && (
                        <span className="shrink-0 font-mono-num text-sm font-black text-(--text-ink)">
                            {amount}
                        </span>
                    )
                )}
            </button>
        </li>
    );
});
