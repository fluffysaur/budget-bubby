/**
 * The recurring item a spend pays for, as a ticket: the due date on a
 * tear-off stub, then the item. Lilac, because it is the picked one.
 */

import { X } from "lucide-react";
import type { RecurringItem } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { DateStub } from "./DateStub";

export interface RecurringTicketProps {
    item: RecurringItem;
    /** The due date being paid. */
    dueOn: string | null;
    onRemove: () => void;
}

/** Half-circle bites where the stub tears off. */
const NOTCH = "absolute left-14 h-1.5 w-3.5 -translate-x-1/2 bg-(--bg-card)";

export function RecurringTicket({
    item,
    dueOn,
    onRemove,
}: RecurringTicketProps) {
    return (
        <div
            data-testid="recurring-ticket"
            className="relative flex items-stretch rounded-2xl bg-(--selected-light) text-(--text-ink)"
        >
            <DateStub
                date={dueOn}
                className="rounded-l-2xl border-r-2 border-dashed border-(--bg-card) bg-(--selected) text-(--text-on-pastel)"
            />
            <span
                aria-hidden="true"
                className={`${NOTCH} top-0 rounded-b-full`}
            />
            <span
                aria-hidden="true"
                className={`${NOTCH} bottom-0 rounded-t-full`}
            />
            <div className="min-w-0 flex-1 space-y-1 py-3 pl-3.5">
                <p className="text-xs font-medium text-(--text-muted)">
                    Pays for
                </p>
                <p className="line-clamp-2 wrap-break-word text-sm font-semibold">
                    {item.name}
                </p>
                <p className="text-xs font-medium text-(--text-muted)">
                    {item.frequency === "monthly" ? (
                        <>
                            Monthly, planned{" "}
                            <CurrencyText amount={item.amount} />
                        </>
                    ) : (
                        "Yearly"
                    )}
                </p>
            </div>
            <button
                type="button"
                onClick={onRemove}
                aria-label={`Not for ${item.name}`}
                className="flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-r-2xl text-(--text-muted) transition-colors hover:text-(--text-ink)"
            >
                <X className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            </button>
        </div>
    );
}

export default RecurringTicket;
