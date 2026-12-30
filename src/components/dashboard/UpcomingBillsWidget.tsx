/**
 * UpcomingBillsWidget Component
 * Shows the next recurring items due (insurance, tax, subscriptions,
 * bills and other), sorted by due date. Credit card bills show in the Home
 * alerts carousel.
 */

import React, { useMemo } from "react";
import { ChevronRight, Plus } from "lucide-react";
import {
    formatDueInDays,
    formatISODate,
    getDaysUntilDue,
    getSingaporeDate,
    MONTH_NAMES_FULL as MONTH_NAMES,
} from "../../lib/dateUtils";
import { TruncatedText } from "../ui/TruncatedText";
import { RecurringTypeBadge } from "../recurring/RecurringTypeBadge";
import type { RecurringItem } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyStateCard } from "../ui/EmptyStateCard";

interface BillRow {
    days: number | null;
    item: RecurringItem;
}

function getDueStatus(p: RecurringItem, days: number | null) {
    if (days !== null && days <= 31) {
        return { text: formatDueInDays(days), urgent: days <= 7 };
    }
    const monthName = p.payment_month
        ? MONTH_NAMES[p.payment_month - 1]
        : "Annual";
    return { text: monthName, urgent: false };
}

export interface UpcomingBillRowProps {
    item: RecurringItem;
    days: number | null;
}

export const UpcomingBillRow = React.memo(function UpcomingBillRow({
    item,
    days,
}: UpcomingBillRowProps) {
    const due = getDueStatus(item, days);

    return (
        <div className="flex min-h-14 items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                    <div className="min-w-0 flex-1">
                        <TruncatedText
                            text={item.name}
                            className="text-sm font-semibold text-(--text-ink)"
                        />
                    </div>
                    <RecurringTypeBadge type={item.type} compactOnMobile />
                </div>
                <span
                    className={`mt-0.5 block text-xs font-semibold ${
                        due.urgent
                            ? "text-(--tone-near-text)"
                            : "text-(--text-muted)"
                    }`}
                >
                    {due.text}
                </span>
            </div>
            <div className="shrink-0 text-right text-(--text-ink)">
                <CurrencyText amount={item.amount} size="md" />
                {item.frequency === "annually" && (
                    <div className="text-2xs font-num text-(--text-muted)">
                        ~
                        <CurrencyText
                            className="font-semibold"
                            amount={item.monthly_amortized_amount}
                        />
                        /mo
                    </div>
                )}
            </div>
        </div>
    );
});
UpcomingBillRow.displayName = "UpcomingBillRow";

export interface UpcomingBillsWidgetProps {
    recurringItems?: RecurringItem[];
    onViewAll?: () => void;
    onAdd?: () => void;
    className?: string;
    /** Overrides "today" (Singapore time) for due-date calculations. */
    referenceDate?: Date;
}

export const UpcomingBillsWidget = React.memo(function UpcomingBillsWidget({
    recurringItems = [],
    onViewAll,
    onAdd,
    className = "",
    referenceDate,
}: UpcomingBillsWidgetProps) {
    // Sort active items by next due date
    // (recurring due day clamped to short months)
    const sortedItems = useMemo<BillRow[]>(() => {
        const today = referenceDate ?? getSingaporeDate();
        const todayStr = formatISODate(today);
        return recurringItems
            .filter((p) => !p.end_date || p.end_date >= todayStr)
            .map((p) => ({ item: p, days: getDaysUntilDue(p, today) }))
            .sort(
                (a, b) =>
                    (a.days ?? Number.POSITIVE_INFINITY) -
                    (b.days ?? Number.POSITIVE_INFINITY),
            );
    }, [recurringItems, referenceDate]);

    const displayItems = sortedItems.slice(0, 3);

    return (
        <Card
            role="region"
            aria-label="Upcoming Bills"
            padding="none"
            className={`px-4 py-2 ${className}`}
        >
            <div className="flex min-h-11 items-center justify-between gap-3">
                <h2 className="section-title min-w-0 truncate">
                    Upcoming Bills
                </h2>
                {onViewAll && displayItems.length > 0 && (
                    <button
                        type="button"
                        onClick={onViewAll}
                        className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 px-1 text-xs font-semibold text-(--text-muted) transition-colors hover:text-(--text-ink)"
                    >
                        <span>View All</span>
                        <ChevronRight
                            className="h-3.5 w-3.5"
                            strokeWidth={2.5}
                            aria-hidden="true"
                        />
                    </button>
                )}
            </div>

            {displayItems.length === 0 ? (
                <EmptyStateCard
                    compact
                    title="Nothing Due"
                    description="Add a recurring item to track due dates."
                    action={
                        <Button
                            variant="primary"
                            size="sm"
                            type="button"
                            onClick={() => {
                                if (onAdd) {
                                    onAdd();
                                } else if (onViewAll) {
                                    onViewAll();
                                } else if (typeof window !== "undefined") {
                                    window.location.hash = "#/recurring";
                                }
                            }}
                            leftIcon={<Plus className="h-3.5 w-3.5 stroke-3" />}
                        >
                            Add Recurring
                        </Button>
                    }
                />
            ) : (
                <div className="divide-y divide-(--border-subtle)">
                    {displayItems.map((row) => (
                        <UpcomingBillRow
                            key={row.item.id}
                            item={row.item}
                            days={row.days}
                        />
                    ))}
                </div>
            )}
        </Card>
    );
});
UpcomingBillsWidget.displayName = "UpcomingBillsWidget";

export default UpcomingBillsWidget;
