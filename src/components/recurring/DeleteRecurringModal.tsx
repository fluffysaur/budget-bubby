/**
 * Confirms deleting a recurring item. One with linked payments offers to end
 * it first, so what was paid stays with it.
 */

import { useEffect, useState } from "react";
import { CalendarX2 } from "lucide-react";
import { getTodayDateString } from "../../lib/dateUtils";
import type { RecurringItem } from "../../types/finance";
import { Button } from "../ui/Button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { CurrencyText } from "../ui/CurrencyText";

export interface DeleteRecurringModalProps {
    /** The item to delete; null closes the modal. */
    item: RecurringItem | null;
    onClose: () => void;
    onEnd: () => Promise<void>;
    onDelete: () => Promise<void>;
}

export function DeleteRecurringModal({
    item,
    onClose,
    onEnd,
    onDelete,
}: DeleteRecurringModalProps) {
    const [deletesAnyway, setDeletesAnyway] = useState(false);
    useEffect(() => setDeletesAnyway(false), [item]);

    const count = item?.payments?.length ?? 0;
    const payments = `${count} ${count === 1 ? "payment" : "payments"}`;
    const hasEnded = Boolean(
        item?.end_date && item.end_date.slice(0, 10) <= getTodayDateString(),
    );
    const offersEnd = count > 0 && !hasEnded && !deletesAnyway;

    if (item && offersEnd) {
        return (
            <ConfirmModal
                isOpen
                onClose={onClose}
                onConfirm={onEnd}
                title="End It Instead?"
                variant="primary"
                confirmLabel="End It"
                icon={<CalendarX2 className="h-4.5 w-4.5" strokeWidth={2.5} />}
            >
                <p className="wrap-break-word text-sm text-(--text-ink)">
                    {item.name} has {payments}. Ending it stops it from now on
                    and keeps its history.
                </p>
                <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    className="mt-2 -ml-4 text-(--accent-coral-ink)"
                    onClick={() => setDeletesAnyway(true)}
                >
                    Delete Anyway
                </Button>
            </ConfirmModal>
        );
    }

    return (
        <ConfirmModal
            isOpen={Boolean(item)}
            onClose={onClose}
            onConfirm={onDelete}
            title="Delete Recurring?"
            variant="danger"
            confirmLabel="Delete"
        >
            {item && (
                <p className="wrap-break-word text-sm text-(--text-ink)">
                    {item.name}, <CurrencyText amount={item.amount} />{" "}
                    {item.frequency === "monthly" ? "a month" : "a year"}.
                    {count > 0 &&
                        ` Its ${payments} ${count === 1 ? "stays as a normal spend" : "stay as normal spends"}.`}
                </p>
            )}
        </ConfirmModal>
    );
}

export default DeleteRecurringModal;
