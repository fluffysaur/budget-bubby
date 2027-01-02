/** An item's linked payments, newest first. Each opens its spend. */

import { ChevronRight } from "lucide-react";
import { formatDisplayDate, formatShortDate } from "../../lib/dateUtils";
import { pastPayments } from "../../lib/recurringPaid";
import type { RecurringItem, RecurringPayment } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";

export interface PaymentHistoryProps {
    item: RecurringItem;
    onOpen?: (payment: RecurringPayment) => void;
}

export function PaymentHistory({ item, onOpen }: PaymentHistoryProps) {
    const payments = pastPayments(item);
    if (payments.length === 0) return null;
    return (
        <section aria-label="Payments" className="pt-2">
            <h3 className="section-title">Payments</h3>
            <ul className="divide-y divide-(--border-subtle)">
                {payments.map((payment) => (
                    <li key={payment.expense_id}>
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            disabled={!onOpen}
                            onClick={() => onOpen?.(payment)}
                            className="flex min-h-12 w-full cursor-pointer items-center gap-3 py-1.5 text-left text-sm text-(--text-ink) disabled:cursor-default"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block font-semibold">
                                    {formatDisplayDate(payment.date)}
                                </span>
                                {payment.due_on &&
                                    payment.due_on !== payment.date && (
                                        <span className="block text-xs font-medium text-(--text-muted)">
                                            Due{" "}
                                            {formatShortDate(payment.due_on)}
                                        </span>
                                    )}
                            </span>
                            <CurrencyText
                                amount={payment.amount}
                                className="shrink-0"
                            />
                            {onOpen && (
                                <ChevronRight
                                    aria-hidden="true"
                                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                                    strokeWidth={2.5}
                                />
                            )}
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default PaymentHistory;
