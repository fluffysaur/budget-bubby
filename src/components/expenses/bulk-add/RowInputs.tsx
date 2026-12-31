import { CurrencyInput } from "../../ui/CurrencyInput";
import { Input } from "../../ui/Input";
import type { BulkAction, BulkRow } from "../../../lib/bulkAddRows";

export type RowField = "amount" | "item" | "category";

export type RegisterRef = (
    rowId: string,
    field: RowField,
    el: HTMLElement | null,
) => void;

interface RowInputProps {
    row: BulkRow;
    index: number;
    error?: string;
    dispatch: React.Dispatch<BulkAction>;
    registerRef: RegisterRef;
    onEnter: (rowId: string, field: "amount" | "item") => void;
    disabled?: boolean;
    /** Borderless until hover/focus, for the desktop table. */
    quiet?: boolean;
    /** Full size with its symbol, for the open row on phones. */
    big?: boolean;
    /** The keypad offers Next, which goes to the following row. */
    hasNext?: boolean;
}

// 16px on mobile prevents iOS zoom-on-focus
const INPUT_CLASS = "min-h-11 text-base! sm:text-sm!";
const QUIET_CLASS =
    "border-transparent! bg-transparent! hover:border-(--border-subtle)! focus:border-(--peony)! focus:bg-(--bg-card)!";

const fieldClass = (quiet?: boolean, error?: string) =>
    `${INPUT_CLASS} ${quiet && !error ? QUIET_CLASS : ""}`;

export function RowAmountInput({
    row,
    index,
    error,
    dispatch,
    registerRef,
    onEnter,
    disabled,
    quiet,
    big = false,
    hasNext = false,
}: RowInputProps) {
    const errorId = `bulk-amount-error-${row.id}`;
    return (
        <>
            <CurrencyInput
                ref={(el) => registerRef(row.id, "amount", el)}
                aria-label={`Amount for row ${index + 1}`}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                entry="cents"
                currency={row.currency}
                hideSymbol={!big}
                sizeVariant={big ? "md" : "sm"}
                data-keypad-next={hasNext ? "true" : undefined}
                data-keypad-title={row.item.trim() || "New expense"}
                quiet={quiet}
                enterKeyHint="next"
                disabled={disabled}
                value={row.amount}
                onValueChange={(amount) =>
                    dispatch({
                        type: "updateRow",
                        id: row.id,
                        patch: { amount },
                    })
                }
                onBlur={() =>
                    dispatch({ type: "touch", id: row.id, field: "amount" })
                }
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        onEnter(row.id, "amount");
                    }
                }}
            />
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className={`mt-1 text-xs font-semibold text-(--accent-coral) ${quiet ? "text-right" : ""}`}
                >
                    {error}
                </p>
            )}
        </>
    );
}

export function RowItemInput({
    row,
    index,
    error,
    dispatch,
    registerRef,
    onEnter,
    disabled,
    quiet,
    guess,
}: RowInputProps & { guess: (text: string) => string | undefined }) {
    const errorId = `bulk-item-error-${row.id}`;
    return (
        <>
            <Input
                ref={(el) => registerRef(row.id, "item", el)}
                aria-label={`Description for row ${index + 1}`}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                placeholder="What was it?"
                enterKeyHint="next"
                autoComplete="off"
                disabled={disabled}
                value={row.item}
                className={fieldClass(quiet, error)}
                onChange={(e) =>
                    dispatch({
                        type: "setItem",
                        id: row.id,
                        item: e.target.value,
                        guessedCategoryId: guess(e.target.value),
                    })
                }
                onBlur={() =>
                    dispatch({ type: "touch", id: row.id, field: "item" })
                }
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        onEnter(row.id, "item");
                    }
                }}
            />
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-1 text-xs font-semibold text-(--accent-coral)"
                >
                    {error}
                </p>
            )}
        </>
    );
}
