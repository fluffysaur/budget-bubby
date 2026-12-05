import { Fragment, memo, useCallback } from "react";
import { MoreHorizontal, Trash2 } from "lucide-react";
import { Button } from "../../ui/Button";
import { guessCategoryId } from "../../../lib/categoryGuess";
import { validateRow, visibleErrors } from "../../../lib/bulkAddRows";
import { CategoryPicker } from "./CategoryPicker";
import { RowAmountInput, RowItemInput } from "./RowInputs";
import { RowDetails } from "./RowDetails";
import type { BulkRowViewProps } from "./types";

interface BulkRowTableRowProps extends BulkRowViewProps {
    detailsOpen: boolean;
    onToggleDetails: (rowId: string) => void;
    onRemove: (rowId: string) => void;
}

/** Desktop: borderless cells (category, description, amount, ⋯ details). */
export const BulkRowTableRow = memo(function BulkRowTableRow({
    row,
    index,
    categories,
    goals,
    rateOverrides,
    showErrors,
    dispatch,
    registerRef,
    onEnter,
    detailsOpen,
    onToggleDetails,
    onRemove,
    disabled,
}: BulkRowTableRowProps) {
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
    const n = index + 1;

    return (
        <Fragment>
            <tr aria-label={`Row ${n}`} className="align-top">
                <td className="py-1 pr-1">
                    <CategoryPicker
                        ref={registerCategory}
                        row={row}
                        index={index}
                        categories={categories}
                        goals={goals}
                        dispatch={dispatch}
                        hasError={Boolean(errors.category)}
                        disabled={disabled}
                        quiet
                    />
                </td>
                <td className="min-w-0 px-1 py-1">
                    <RowItemInput
                        row={row}
                        index={index}
                        error={errors.item}
                        dispatch={dispatch}
                        registerRef={registerRef}
                        onEnter={onEnter}
                        disabled={disabled}
                        guess={guess}
                        quiet
                    />
                </td>
                <td className="px-1 py-1">
                    <RowAmountInput
                        row={row}
                        index={index}
                        error={errors.amount}
                        dispatch={dispatch}
                        registerRef={registerRef}
                        onEnter={onEnter}
                        disabled={disabled}
                        quiet
                    />
                </td>
                <td className="py-1 pl-1">
                    <Button
                        variant="ghost"
                        size="icon-md"
                        aria-label={`More for row ${n}`}
                        aria-expanded={detailsOpen}
                        disabled={disabled}
                        onClick={() => onToggleDetails(row.id)}
                        className={
                            detailsOpen ? "bg-(--pastel-lilac-light)!" : ""
                        }
                    >
                        <MoreHorizontal className="h-5 w-5" strokeWidth={2.5} />
                    </Button>
                </td>
            </tr>
            {detailsOpen && (
                <tr aria-label={`Details for row ${n}`}>
                    <td colSpan={4} className="pb-3 pt-1">
                        <div className="rounded-2xl border-2 border-(--border-subtle) bg-(--bg-canvas) px-4 py-2">
                            <RowDetails
                                row={row}
                                index={index}
                                rateOverrides={rateOverrides}
                                dispatch={dispatch}
                                disabled={disabled}
                                columns={2}
                            />
                            <div className="flex justify-end pt-2">
                                <Button
                                    variant="ghost"
                                    size="md"
                                    className="min-h-11 text-(--accent-coral)!"
                                    leftIcon={
                                        <Trash2
                                            className="h-4 w-4"
                                            strokeWidth={2.5}
                                        />
                                    }
                                    disabled={disabled}
                                    onClick={() => onRemove(row.id)}
                                >
                                    Remove row
                                </Button>
                            </div>
                        </div>
                    </td>
                </tr>
            )}
        </Fragment>
    );
});
