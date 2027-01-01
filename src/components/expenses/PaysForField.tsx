/**
 * "Pays for" in the expense form: the picked recurring item as a ticket with
 * one line on what will count, or a row that opens the picker.
 */

import { ChevronRight, Repeat } from "lucide-react";
import type { ReactNode } from "react";
import { formatShortDate, MONTH_NAMES_FULL } from "../../lib/dateUtils";
import { getRecurringMonthlyAmount } from "../../lib/recurringItems";
import { isPaymentPlanned } from "../../lib/recurringLinks";
import type { RecurringItem } from "../../types/finance";
import { RecurringTicket } from "../recurring/RecurringTicket";
import { CurrencyText } from "../ui/CurrencyText";

export interface PaysForFieldProps {
    item: RecurringItem | null;
    dueOn: string | null;
    /** The spend's amount in SGD. */
    amount: number;
    /** The spend's date, 'YYYY-MM-DD'. */
    date: string;
    /** The spend being edited, so it isn't taken for a second payment. */
    expenseId?: string;
    onOpenPicker: () => void;
    onRemove: () => void;
}

const monthName = (date: string) =>
    MONTH_NAMES_FULL[Number(date.slice(5, 7)) - 1];

/** What this spend adds to spending once linked. */
function countingNote({
    item,
    dueOn,
    amount,
    date,
    expenseId,
}: Pick<PaysForFieldProps, "dueOn" | "amount" | "date" | "expenseId"> & {
    item: RecurringItem;
}): ReactNode {
    if (isPaymentPlanned(item)) {
        return (
            <>
                Already planned at{" "}
                <CurrencyText amount={getRecurringMonthlyAmount(item)} /> a
                month, so it adds <CurrencyText amount={0} />.
            </>
        );
    }
    if (amount <= 0 || !date || !dueOn) return null;
    const hasOtherPayment = (item.payments ?? []).some(
        (p) =>
            p.expense_id !== expenseId &&
            p.due_on?.slice(0, 7) === dueOn.slice(0, 7),
    );
    if (hasOtherPayment) {
        return <>{formatShortDate(dueOn)} is already paid, so both count.</>;
    }
    const counts = (
        <>
            Counts <CurrencyText amount={amount} /> in {monthName(date)}
        </>
    );
    if (date.slice(0, 7) !== dueOn.slice(0, 7)) {
        return (
            <>
                {counts} and pays {monthName(dueOn)}.
            </>
        );
    }
    if (Math.abs(amount - item.amount) < 0.005) return <>{counts}, once.</>;
    return (
        <>
            {counts}, not <CurrencyText amount={item.amount} />.
        </>
    );
}

export function PaysForField({
    item,
    onOpenPicker,
    onRemove,
    ...spend
}: PaysForFieldProps) {
    if (!item) {
        return (
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={onOpenPicker}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-2xl bg-(--bg-cream) px-3 text-left text-sm font-semibold text-(--text-ink) transition-press active:scale-[0.99]"
            >
                <Repeat
                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                    strokeWidth={2.5}
                    aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                    Pays for a recurring item
                </span>
                <ChevronRight
                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                    aria-hidden="true"
                />
            </button>
        );
    }
    const note = countingNote({ item, ...spend });
    return (
        <div>
            <RecurringTicket
                item={item}
                dueOn={spend.dueOn}
                onRemove={onRemove}
            />
            {note && (
                <p
                    data-testid="pays-for-note"
                    className="mt-1.5 px-1 text-xs font-medium text-(--text-muted)"
                >
                    {note}
                </p>
            )}
        </div>
    );
}

export default PaysForField;
