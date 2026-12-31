import { memo, useCallback } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "../../ui/Button";
import { guessCategoryId } from "../../../lib/categoryGuess";
import { validateRow, visibleErrors } from "../../../lib/bulkAddRows";
import { CategoryPicker } from "./CategoryPicker";
import { RowAmountInput, RowItemInput } from "./RowInputs";
import type { BulkRowViewProps } from "./types";

interface BulkRowCardProps extends BulkRowViewProps {
    onOpenDetails: (rowId: string) => void;
    /** Another row follows this one. */
    hasNext: boolean;
}

/** Phone: the one row being typed in. Every other row is a BulkRowLine. */
export const BulkRowCard = memo(function BulkRowCard({
    row,
    index,
    categories,
    goals,
    rateOverrides,
    showErrors,
    dispatch,
    registerRef,
    onEnter,
    onOpenDetails,
    hasNext,
    disabled,
}: BulkRowCardProps) {
    const errors = visibleErrors(
        row,
        validateRow(row, { rateOverrides }),
        showErrors,
    );
    const guess = useCallback(
        (text: string) => guessCategoryId(text, categories),
        [categories],
    );
    const registerCategory = useCallback(
        (el: HTMLButtonElement | null) => registerRef(row.id, "category", el),
        [registerRef, row.id],
    );

    return (
        <li
            role="group"
            aria-label={`Row ${index + 1}`}
            data-tap-row
            data-keypad-row
            data-open="true"
            className="space-y-2 bg-(--pastel-lilac-light) p-3"
        >
            <RowAmountInput
                row={row}
                index={index}
                error={errors.amount}
                dispatch={dispatch}
                registerRef={registerRef}
                onEnter={onEnter}
                disabled={disabled}
                hasNext={hasNext}
                big
            />
            <RowItemInput
                row={row}
                index={index}
                error={errors.item}
                dispatch={dispatch}
                registerRef={registerRef}
                onEnter={onEnter}
                disabled={disabled}
                guess={guess}
            />
            <div className="flex items-center gap-2">
                <CategoryPicker
                    ref={registerCategory}
                    row={row}
                    index={index}
                    categories={categories}
                    goals={goals}
                    dispatch={dispatch}
                    hasError={Boolean(errors.category)}
                    disabled={disabled}
                    className="flex-1"
                />
                <Button
                    variant="ghost"
                    size="icon-md"
                    aria-label={`More for row ${index + 1}`}
                    disabled={disabled}
                    onClick={() => onOpenDetails(row.id)}
                    className="shrink-0"
                >
                    <MoreHorizontal className="h-5 w-5" strokeWidth={2.5} />
                </Button>
            </div>
        </li>
    );
});
