/**
 * UpcomingBillsWidget Component
 * Shows the next recurring items due (insurance, tax, subscriptions,
 * bills and other), sorted by due date. One that is paid moves to its next
 * due date. Credit card bills show in the notifications.
 */

import React, { useMemo } from "react";
import { ChevronRight, Plus } from "lucide-react";
import {
    daysBetweenISO,
    formatDueInDays,
    formatISODate,
    formatShortDate,
    getSingaporeDate,
    MONTH_NAMES_FULL as MONTH_NAMES,
} from "../../lib/dateUtils";
import { upcomingBills } from "../../lib/recurringPaid";
import { TruncatedText } from "../ui/TruncatedText";
import { RecurringTypeBadge } from "../recurring/RecurringTypeBadge";
import type { RecurringItem } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyStateCard } from "../ui/EmptyStateCard";

interface BillRow {
    days: number | null;
    dueOn: string | null;
    item: RecurringItem;
}

function getDueStatus(
    p: RecurringItem,
    days: number | null,
    dueOn?: string | null,
) {
    if (days !== null && days <= 31) {
        return { text: formatDueInDays(days), urgent: days <= 7 };
    }
    // Paid early, so the next one is over a month away
    if (p.frequency === "monthly" && dueOn) {
        return { text: `Due ${formatShortDate(dueOn)}`, urgent: false };
    }
    const monthName = p.payment_month
        ? MONTH_NAMES[p.payment_month - 1]
        : "Annual";
    return { text: monthName, urgent: false };
}

export interface UpcomingBillRowProps {
    item: RecurringItem;
    days: number | null;
    /** 'YYYY-MM-DD', for a date further off than the day count. */
    dueOn?: string | null;
}

export const UpcomingBillRow = React.memo(function UpcomingBillRow({
    item,
    days,
    dueOn,
}: UpcomingBillRowProps) {
    const due = getDueStatus(item, days, dueOn);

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
    const { rows: displayItems, next } = useMemo<{
        rows: BillRow[];
        /** Set once everything due this month is paid. */
        next: string | null;
    }>(() => {
        const today = referenceDate ?? getSingaporeDate();
        const todayStr = formatISODate(today);
        const { bills, allPaid } = upcomingBills(recurringItems, today);
        if (allPaid) {
            const first = bills.find((b) => b.dueOn);
            return {
                rows: [],
                next: first?.dueOn
                    ? `Next up is ${first.item.name} on ${formatShortDate(
                          formatISODate(first.dueOn),
                      )}.`
                    : "Nothing else is due.",
            };
        }
        return {
            rows: bills.slice(0, 3).map(({ item, dueOn: date }) => {
                const dueOn = date && formatISODate(date);
                return {
                    item,
                    dueOn,
                    days:
                        dueOn === null ? null : daysBetweenISO(todayStr, dueOn),
                };
            }),
            next: null,
        };
    }, [recurringItems, referenceDate]);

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
                {onViewAll && (displayItems.length > 0 || next) && (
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

            {next ? (
                <EmptyStateCard compact title="All Paid" description={next} />
            ) : displayItems.length === 0 ? (
                <EmptyStateCard
                    compact
                    title="Nothing Due"
                    description="Add a recurring item to track due dates."
                    action={
                        <Button
                            variant="primary"
                            size="md"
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
                            dueOn={row.dueOn}
                        />
                    ))}
                </div>
            )}
        </Card>
    );
});
UpcomingBillsWidget.displayName = "UpcomingBillsWidget";

export default UpcomingBillsWidget;
