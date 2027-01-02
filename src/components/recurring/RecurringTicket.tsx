/**
 * A recurring item's due date as a ticket: the date on a tear-off stub, then
 * the item. Lilac when it is picked for a spend, plain while it is due, and
 * green with a stamp once it is paid.
 */

import type { ReactNode } from "react";
import { X } from "lucide-react";
import type { RecurringItem } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { DateStub } from "./DateStub";
import { PaidStamp } from "./PaidStamp";

export type TicketTone = "picked" | "due" | "paid";

export interface RecurringTicketProps {
    item: RecurringItem;
    /** The due date being paid. */
    dueOn: string | null;
    tone?: TicketTone;
    /** Over the name. */
    label?: string;
    /** Under the name; what is planned unless set. */
    detail?: ReactNode;
    /** Stamped as its Sort Spend card leaves to the right. */
    stampsOnSave?: boolean;
    onRemove?: () => void;
}

/** Half-circle bites where the stub tears off. */
const NOTCH = "absolute left-14 h-1.5 w-3.5 -translate-x-1/2 bg-(--bg-card)";

const TONES: Record<TicketTone, { body: string; stub: string }> = {
    picked: {
        body: "bg-(--selected-light)",
        stub: "bg-(--selected) text-(--text-on-pastel)",
    },
    due: { body: "bg-(--bg-cream)", stub: "bg-(--oat)" },
    paid: {
        body: "bg-(--bg-cream)",
        stub: "bg-(--tone-ok-bg) text-(--tone-ok-text)",
    },
};

/** Lands once the deck marks its card as leaving (see SortDeck). */
const LANDS =
    "scale-150 opacity-0 transition-[opacity,transform] duration-150 group-data-[leaving=right]/deck:scale-100 group-data-[leaving=right]/deck:opacity-100 motion-reduce:scale-100 motion-reduce:transition-none";

export function RecurringTicket({
    item,
    dueOn,
    tone = "picked",
    label = "Pays for",
    detail,
    stampsOnSave = false,
    onRemove,
}: RecurringTicketProps) {
    return (
        <div
            data-testid="recurring-ticket"
            className={`relative flex items-stretch rounded-2xl text-(--text-ink) ${TONES[tone].body}`}
        >
            <DateStub
                date={dueOn}
                hideDay={item.frequency === "annually" && !item.due_day}
                className={`rounded-l-2xl border-r-2 border-dashed border-(--bg-card) ${TONES[tone].stub}`}
            />
            <span
                aria-hidden="true"
                className={`${NOTCH} top-0 rounded-b-full`}
            />
            <span
                aria-hidden="true"
                className={`${NOTCH} bottom-0 rounded-t-full`}
            />
            <div className="min-w-0 flex-1 space-y-1 py-3 pr-3 pl-3.5">
                <p className="text-xs font-medium text-(--text-muted)">
                    {label}
                </p>
                <p className="line-clamp-2 wrap-break-word text-sm font-semibold">
                    {item.name}
                </p>
                <p className="text-xs font-medium text-(--text-muted)">
                    {detail ??
                        (item.frequency === "monthly" ? (
                            <>
                                Monthly, planned{" "}
                                <CurrencyText amount={item.amount} />
                            </>
                        ) : (
                            "Yearly"
                        ))}
                </p>
            </div>
            {/* Beside the short top line, so it never covers text */}
            {(stampsOnSave || tone === "paid") && (
                <span
                    aria-hidden={stampsOnSave || undefined}
                    className={`pointer-events-none absolute top-2 ${
                        onRemove ? "right-11" : "right-3"
                    } ${stampsOnSave ? LANDS : ""}`}
                >
                    <PaidStamp />
                </span>
            )}
            {onRemove && (
                <button
                    type="button"
                    onClick={onRemove}
                    aria-label={`Not for ${item.name}`}
                    className="flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-r-2xl text-(--text-muted) transition-colors hover:text-(--text-ink)"
                >
                    <X
                        className="h-4 w-4"
                        strokeWidth={2.5}
                        aria-hidden="true"
                    />
                </button>
            )}
        </div>
    );
}

export default RecurringTicket;
