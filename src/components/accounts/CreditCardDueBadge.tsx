import { formatDisplayDate } from "../../lib/dateUtils";
import { Badge } from "../ui/Badge";
import type { CreditCardEntry } from "./creditCardEntry";

/** Overdue and due today differ by icon and words, not just colour. */
export function CreditCardDueBadge({
    entry,
    label,
}: {
    entry: CreditCardEntry;
    label?: string;
}) {
    const { stmt, pendingCycle, status } = entry;
    const dueDate = stmt?.due_date ?? pendingCycle!.dueDate;
    const variant = stmt?.is_paid
        ? "paid"
        : status.isOverdue
          ? "over"
          : status.isDueToday
            ? "near"
            : "due";

    return (
        <Badge
            variant={variant}
            size="sm"
            title={`Due ${formatDisplayDate(dueDate)}`}
        >
            {label ?? (status.isDueToday ? "Due today" : status.label)}
        </Badge>
    );
}
