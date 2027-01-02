/** One item on the Recurring page: its due date, what it is, and if it's paid. */

import type { ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import { MONTH_NAMES_SHORT } from "../../lib/dateUtils";
import { RECURRING_TYPE_LABELS } from "../../lib/recurringItems";
import { pastPayments } from "../../lib/recurringPaid";
import type { RecurringItem } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { TruncatedText } from "../ui/TruncatedText";
import { DateStub } from "./DateStub";
import { PaidStamp } from "./PaidStamp";

export interface RecurringRowProps {
    item: RecurringItem;
    /** 'YYYY-MM-DD'; null when it has ended or has no set date. */
    dueOn: string | null;
    /** What was really paid for that date, or null. */
    paid?: number | null;
    /** Yearly and not due this month: says when it was last paid instead. */
    isLater?: boolean;
    isEnded?: boolean;
    /** Payments can be linked, so none is worth saying. */
    canLink?: boolean;
    ownerMark: ReactNode;
    badges: ReactNode;
    onOpen: () => void;
}

function LastPaid({ item }: { item: RecurringItem }) {
    const last = pastPayments(item)[0];
    if (!last) return <>No payment linked</>;
    const [year, month] = (last.due_on ?? last.date).split("-");
    return (
        <span className="inline-flex items-center gap-1 font-semibold text-(--tone-ok-text)">
            <Check
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={3}
                aria-hidden="true"
            />
            Paid {MONTH_NAMES_SHORT[Number(month) - 1]} {year}
        </span>
    );
}

export function RecurringRow({
    item,
    dueOn,
    paid = null,
    isLater = false,
    isEnded = false,
    canLink = false,
    ownerMark,
    badges,
    onOpen,
}: RecurringRowProps) {
    const isPaid = paid !== null;
    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOpen}
            className={`flex min-h-16 w-full cursor-pointer items-center gap-2.5 py-2 text-left text-(--text-ink) transition-press active:scale-[0.99] ${
                isEnded ? "opacity-60" : ""
            }`}
        >
            <DateStub
                date={dueOn}
                hideDay={item.frequency === "annually" && !item.due_day}
                className={`min-h-12 self-center rounded-2xl ${
                    isPaid
                        ? "bg-(--tone-ok-bg) text-(--tone-ok-text)"
                        : "bg-(--oat)"
                }`}
            />
            <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span className="flex w-full min-w-0 text-sm font-semibold">
                    <TruncatedText text={item.name} clickThrough />
                </span>
                <span className="flex max-w-full min-w-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap text-(--text-muted)">
                    {!isLater && ownerMark}
                    {isLater && canLink ? (
                        <LastPaid item={item} />
                    ) : (
                        <MetaList
                            nowrap
                            items={[
                                RECURRING_TYPE_LABELS[item.type],
                                item.paid_from_cpf_oa && "CPF OA",
                            ]}
                        />
                    )}
                </span>
                {badges}
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
                <CurrencyText
                    amount={isPaid ? paid : item.amount}
                    className={isPaid ? "text-(--text-muted)" : ""}
                />
                {isPaid && <PaidStamp />}
                {isLater && (
                    <span className="flex items-center gap-1 text-xs font-medium text-(--text-muted)">
                        {ownerMark}a year
                    </span>
                )}
            </span>
            <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-(--text-muted)"
                strokeWidth={2.5}
            />
        </button>
    );
}

export default RecurringRow;
