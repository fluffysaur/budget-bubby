/**
 * RecurringTable Component
 * Slim list of recurring items: insurance, tax, subscriptions, bills and
 * other.
 * Features:
 * - A paid bar for the items due this month, then one list in date order with
 *   paid rows stamped in place. Yearly items due another month sit in "Later"
 * - Rows: due date, name, type, amount; the rest is in a detail sheet with
 *   this month's ticket and past payments
 * - Optional title with a count that follows the filters ("7 of 9 items")
 * - Search by recurring item name or notes
 * - Type and Status dropdowns (Status defaults to Active; Active includes not-yet-started)
 * - Ended items dimmed with an "Ended" badge; future items show "Starts Mon 'YY"
 * - Empty states: no items (add CTA) and no matches (clear filters)
 * - Edit and Delete from the sheet
 */

import { useState, useMemo } from "react";
import { AlertCircle, Pencil, Plus, Search } from "lucide-react";
import {
    formatISODate,
    formatMonth,
    formatShortMonth,
    getSingaporeDate,
    MONTH_NAMES_SHORT as MONTH_NAMES,
} from "../../lib/dateUtils";
import { Select, type SelectOption } from "../ui/dropdown";
import { Input } from "../ui/Input";
import { TruncatedText } from "../ui/TruncatedText";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { MeterBar } from "../ui/MeterBar";
import { DetailRows, DetailSheet } from "../ui/DetailSheet";
import { getNextRecurringDate } from "./nextDate";
import { PaymentHistory } from "./PaymentHistory";
import { RecurringRow } from "./RecurringRow";
import { RecurringTicket } from "./RecurringTicket";
import { dueDateInMonth } from "../../lib/recurringLinks";
import { dueInMonth, type DueItem } from "../../lib/recurringPaid";
import {
    getRecurringItemStatus,
    RECURRING_ITEM_TYPES,
    RECURRING_TYPE_LABELS,
    resolveRecurringStartDate,
    type RecurringItemStatus,
} from "../../lib/recurringItems";
import type {
    HouseholdMember,
    RecurringItem,
    RecurringItemType,
    RecurringPayment,
    SavingsGoal,
} from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { m, AnimatePresence } from "motion/react";
import { listItem } from "../../lib/motion";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { useOptionalBubby } from "../../context/BubbyContext";
import { BubbyPair, MemberBubby } from "../bubby/MemberBubby";

export interface RecurringTableProps {
    recurringItems: RecurringItem[];
    onEdit?: (recurringItem: RecurringItem) => void;
    /** Asks for confirmation; the item is deleted by the caller. */
    onDelete?: (item: RecurringItem) => void;
    /** Shown as the empty-state CTA when there are no items at all */
    onAdd?: () => void;
    className?: string;
    /** Heading shown above the filters, with the filtered item count */
    title?: string;
    /** Overrides "today" (Singapore time) for Active / Ended status. */
    referenceDate?: Date;
    /** Household goals for resolving linked-cost badges and start dates. */
    goals?: SavingsGoal[];
    /** Shows what is paid. Off until spends can be linked to items. */
    canLink?: boolean;
    /** Opens the spend behind a past payment. */
    onOpenPayment?: (payment: RecurringPayment) => void;
}

interface TableRow {
    item: RecurringItem;
    dueOn: string | null;
    paid: number | null;
    isLater: boolean;
    isEnded: boolean;
}

/** How much of this month's recurring items is paid. */
function PaidBar({ due, month }: { due: DueItem[]; month: string }) {
    const paidCount = due.filter((d) => d.paid !== null).length;
    const toGo = due.reduce(
        (sum, d) => sum + (d.paid === null ? Number(d.item.amount) || 0 : 0),
        0,
    );
    const label = `${paidCount} of ${due.length} paid in ${
        MONTH_NAMES[Number(month.slice(5, 7)) - 1]
    }`;
    return (
        <div className="border-b border-(--border-subtle) py-3">
            <div className="mb-2 flex items-baseline justify-between gap-2">
                <p className="text-sm font-bold text-(--text-ink)">{label}</p>
                <p className="shrink-0 text-xs font-semibold text-(--text-muted)">
                    {paidCount === due.length ? (
                        <span className="text-(--tone-ok-text)">All paid</span>
                    ) : (
                        <>
                            <CurrencyText amount={toGo} /> to go
                        </>
                    )}
                </p>
            </div>
            <MeterBar
                value={paidCount}
                max={due.length}
                tone="ok"
                aria-label={label}
            />
        </div>
    );
}

const EMPTY_GOALS: SavingsGoal[] = [];

type StatusFilter = "active" | "ended" | "all";

const TYPE_FILTER_OPTIONS: SelectOption[] = [
    { value: "all", label: "All types" },
    ...RECURRING_ITEM_TYPES.map((t) => ({
        value: t,
        label: RECURRING_TYPE_LABELS[t],
    })),
];

const STATUS_FILTER_OPTIONS: SelectOption[] = [
    { value: "active", label: "Active" },
    { value: "ended", label: "Ended" },
    { value: "all", label: "All" },
];

function formatStartsLabel(startDate: string): string {
    const [y, m] = formatMonth(startDate).split("-");
    return `Starts ${MONTH_NAMES[Number(m) - 1]} '${y.slice(2)}`;
}

/** "12 Sep", or "Sep" without a due day; the year only when it differs. */
function formatNextDate(item: RecurringItem, date: Date, today: Date): string {
    const day =
        item.frequency === "monthly" || item.due_day
            ? `${date.getDate()} `
            : "";
    const year =
        date.getFullYear() === today.getFullYear()
            ? ""
            : ` '${String(date.getFullYear()).slice(2)}`;
    return `${day}${MONTH_NAMES[date.getMonth()]}${year}`;
}

const NO_MEMBERS: HouseholdMember[] = [];

export function RecurringTable({
    recurringItems,
    onEdit,
    onDelete,
    onAdd,
    className = "",
    referenceDate,
    title,
    goals = EMPTY_GOALS,
    canLink = false,
    onOpenPayment,
}: RecurringTableProps) {
    const household = useOptionalHousehold();
    const bubby = useOptionalBubby();
    const members = household?.members?.length
        ? household.members
        : (bubby?.members ?? NO_MEMBERS);
    const [searchTerm, setSearchTerm] = useState<string>("");
    const [selectedType, setSelectedType] = useState<"all" | RecurringItemType>(
        "all",
    );
    const [selectedStatus, setSelectedStatus] =
        useState<StatusFilter>("active");
    const [openId, setOpenId] = useState<string | null>(null);
    const today = useMemo(
        () => referenceDate ?? getSingaporeDate(),
        [referenceDate],
    );

    const goalsById = useMemo(
        () => new Map(goals.map((g) => [g.id, g])),
        [goals],
    );

    // Status of each item as of this month
    const statusById = useMemo(() => {
        const month = formatMonth(today);
        const map = new Map<string, RecurringItemStatus>();
        for (const item of recurringItems) {
            map.set(item.id, getRecurringItemStatus(item, month, goalsById));
        }
        return map;
    }, [recurringItems, today, goalsById]);

    // Filtered recurring items
    const filteredItems = useMemo(() => {
        return recurringItems.filter((recurringItem) => {
            // Status filter (Active includes not-yet-started items)
            const isEnded = statusById.get(recurringItem.id) === "ended";
            if (selectedStatus === "active" && isEnded) return false;
            if (selectedStatus === "ended" && !isEnded) return false;

            // Type filter
            if (selectedType !== "all" && recurringItem.type !== selectedType) {
                return false;
            }

            // Search term
            if (searchTerm.trim()) {
                const query = searchTerm.toLowerCase();
                const matchesName = recurringItem.name
                    .toLowerCase()
                    .includes(query);
                const matchesNotes =
                    recurringItem.notes?.toLowerCase().includes(query) ?? false;
                if (!matchesName && !matchesNotes) {
                    return false;
                }
            }

            return true;
        });
    }, [recurringItems, selectedType, selectedStatus, searchTerm, statusById]);

    const hasNoItems = recurringItems.length === 0;
    const totalCount = recurringItems.length;
    const shownCount = filteredItems.length;
    const countLabel =
        shownCount === totalCount
            ? `${totalCount} ${totalCount === 1 ? "item" : "items"}`
            : `${shownCount} of ${totalCount} items`;

    // Owner label and member from the household member list
    const getOwner = (ownerId: string) => {
        const member = members.find((mem) => mem.id === ownerId);
        if (!member) return { label: "Joint", member: null };
        return {
            label: member.display_name,
            member,
        };
    };

    const statusBadges = (item: RecurringItem) => {
        const status = statusById.get(item.id);
        const linkedGoal = item.goal_id
            ? goalsById.get(item.goal_id)
            : undefined;
        const start = resolveRecurringStartDate(item, goalsById);
        const offset = item.goal_offset_months ?? 0;
        const startsSoon = status === "upcoming" && start;
        if (!linkedGoal && status !== "ended" && !startsSoon) return null;
        return (
            <span className="flex min-w-0 flex-wrap items-center gap-1">
                {linkedGoal && (
                    <Badge
                        variant="butter"
                        size="sm"
                        className="min-w-0 max-w-full"
                    >
                        <span className="truncate">
                            {linkedGoal.emoji || "🎯"} {linkedGoal.title}
                            {offset > 0 ? ` +${offset}m` : ""}
                        </span>
                    </Badge>
                )}
                {status === "ended" ? (
                    <Badge variant="slate" size="sm">
                        Ended
                    </Badge>
                ) : (
                    startsSoon && (
                        <Badge variant="lilac" size="sm">
                            {formatStartsLabel(start)}
                        </Badge>
                    )
                )}
            </span>
        );
    };

    const thisMonth = formatMonth(today);
    const due = useMemo(
        () => dueInMonth(filteredItems, thisMonth, goalsById),
        [filteredItems, thisMonth, goalsById],
    );

    /** This month and ongoing items in date order, then yearly ones for later. */
    const { current, later } = useMemo(() => {
        const dueById = new Map(due.map((d) => [d.item.id, d]));
        const rows = filteredItems.map((item): TableRow => {
            const isEnded = statusById.get(item.id) === "ended";
            const dueNow = dueById.get(item.id);
            if (isEnded || dueNow) {
                return {
                    item,
                    isEnded,
                    isLater: false,
                    dueOn: dueNow?.dueOn ?? null,
                    paid: dueNow?.paid ?? null,
                };
            }
            // No spend pays a CPF OA item, so it just shows this month's date
            const isOwnMonth =
                item.paid_from_cpf_oa &&
                item.frequency === "monthly" &&
                statusById.get(item.id) === "active";
            const next = getNextRecurringDate(item, today, goalsById);
            return {
                item,
                isEnded,
                isLater: item.frequency === "annually",
                dueOn: isOwnMonth
                    ? dueDateInMonth(item, thisMonth)
                    : next && formatISODate(next),
                paid: null,
            };
        });
        const byDate = (a: TableRow, b: TableRow) =>
            (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") ||
            a.item.name.localeCompare(b.item.name);
        return {
            current: rows.filter((r) => !r.isLater).sort(byDate),
            later: rows.filter((r) => r.isLater).sort(byDate),
        };
    }, [filteredItems, due, statusById, thisMonth, today, goalsById]);

    const nextDateText = (item: RecurringItem): string | null => {
        const date = getNextRecurringDate(item, today, goalsById);
        return date ? formatNextDate(item, date, today) : null;
    };

    const ownerMark = (ownerId: string) => {
        const { label, member } = getOwner(ownerId);
        return (
            <span className="flex shrink-0 items-center">
                {member ? (
                    <MemberBubby
                        member={member}
                        members={members}
                        className="h-5 w-5"
                        decorative
                    />
                ) : (
                    <BubbyPair
                        members={members}
                        penguinClassName="h-4.5 w-4.5"
                        decorative
                    />
                )}
                <span className="sr-only">{label}</span>
            </span>
        );
    };

    const renderRow = (row: TableRow) => (
        <m.li key={row.item.id} {...listItem}>
            <RecurringRow
                {...row}
                canLink={canLink}
                ownerMark={ownerMark(row.item.owner_id)}
                badges={statusBadges(row.item)}
                onOpen={() => setOpenId(row.item.id)}
            />
        </m.li>
    );

    // Looked up by id so the open sheet follows saves and closes on delete
    const openItem = recurringItems.find((item) => item.id === openId);
    const openDue = due.find((d) => d.item.id === openId);

    const detailRows = (item: RecurringItem) => {
        const isMonthly = item.frequency === "monthly";
        const next = nextDateText(item);
        const linkedGoal = item.goal_id
            ? goalsById.get(item.goal_id)
            : undefined;
        const paymentMonth = item.payment_month ?? 0;
        const renewal = isMonthly
            ? "Monthly"
            : paymentMonth >= 1 && paymentMonth <= 12
              ? `${MONTH_NAMES[paymentMonth - 1]} (M${paymentMonth})`
              : "N/A";
        const start = resolveRecurringStartDate(item, goalsById);
        return [
            { label: "Owner", value: getOwner(item.owner_id).label },
            {
                label: "Frequency",
                value: <span className="capitalize">{item.frequency}</span>,
            },
            {
                label: "Amount",
                value: <CurrencyText amount={item.amount} />,
            },
            {
                label: "Per Month",
                value: <CurrencyText amount={item.monthly_amortized_amount} />,
            },
            { label: "Renewal", value: renewal },
            ...(next ? [{ label: "Next Date", value: next }] : []),
            ...(start
                ? [{ label: "Starts", value: formatShortMonth(start) }]
                : []),
            ...(item.end_date
                ? [{ label: "Ends", value: formatShortMonth(item.end_date) }]
                : []),
            ...(item.paid_from_cpf_oa
                ? [{ label: "Paid From", value: "CPF OA" }]
                : []),
            ...(linkedGoal
                ? [
                      {
                          label: "Goal",
                          value: (
                              <span className="block max-w-48">
                                  <TruncatedText text={linkedGoal.title} />
                              </span>
                          ),
                      },
                  ]
                : []),
        ];
    };

    return (
        <div className={`space-y-3 ${className}`}>
            {title && (
                <div className="flex items-center justify-between gap-2">
                    <h2 className="section-title">{title}</h2>
                    <span className="shrink-0 text-xs font-medium text-(--text-muted)">
                        {countLabel}
                    </span>
                </div>
            )}

            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
                {/* Search input */}
                <Input
                    type="text"
                    sizeVariant="sm"
                    containerClassName="flex-1"
                    leftIcon={<Search className="h-4 w-4" />}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name or notes..."
                    rightElement={
                        searchTerm ? (
                            <button
                                type="button"
                                onClick={() => setSearchTerm("")}
                                className="text-xs font-semibold text-(--text-muted) hover:text-(--text-ink)"
                            >
                                Clear
                            </button>
                        ) : undefined
                    }
                />

                {/* Type & Status filters */}
                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                    <Select
                        aria-label="Type filter"
                        sizeVariant="sm"
                        containerClassName="sm:w-40"
                        value={selectedType}
                        onValueChange={(v) =>
                            setSelectedType(v as "all" | RecurringItemType)
                        }
                        options={TYPE_FILTER_OPTIONS}
                    />
                    <Select
                        aria-label="Status filter"
                        sizeVariant="sm"
                        containerClassName="sm:w-32"
                        value={selectedStatus}
                        onValueChange={(v) =>
                            setSelectedStatus(v as StatusFilter)
                        }
                        options={STATUS_FILTER_OPTIONS}
                    />
                </div>
            </div>

            {(current.length > 0 || later.length === 0) && (
                <Card padding="none" className="px-3.5">
                    {filteredItems.length === 0 ? (
                        <div className="py-12 text-center text-(--text-muted)">
                            <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-60" />
                            <p className="font-semibold text-base text-(--text-ink) font-display">
                                {hasNoItems
                                    ? "Nothing Recurring"
                                    : "No Matches"}
                            </p>
                            <p className="text-xs text-(--text-muted) mt-1">
                                {hasNoItems
                                    ? "Add a bill or subscription to start tracking."
                                    : "Try another search or filter."}
                            </p>
                            {hasNoItems
                                ? onAdd && (
                                      <Button
                                          variant="primary"
                                          size="md"
                                          className="mt-3"
                                          leftIcon={
                                              <Plus
                                                  className="w-3.5 h-3.5"
                                                  strokeWidth={2.5}
                                              />
                                          }
                                          onClick={onAdd}
                                      >
                                          Add Recurring
                                      </Button>
                                  )
                                : (searchTerm ||
                                      selectedType !== "all" ||
                                      selectedStatus !== "all") && (
                                      <Button
                                          variant="secondary"
                                          size="sm"
                                          className="mt-3"
                                          onClick={() => {
                                              setSearchTerm("");
                                              setSelectedType("all");
                                              setSelectedStatus("all");
                                          }}
                                      >
                                          Clear Filters
                                      </Button>
                                  )}
                        </div>
                    ) : (
                        <>
                            {canLink && due.length > 0 && (
                                <PaidBar due={due} month={thisMonth} />
                            )}
                            <ul className="divide-y divide-(--border-subtle)">
                                <AnimatePresence initial={false}>
                                    {current.map(renderRow)}
                                </AnimatePresence>
                            </ul>
                        </>
                    )}
                </Card>
            )}

            {later.length > 0 && (
                <Card
                    role="region"
                    aria-label="Later"
                    padding="none"
                    className="px-3.5 pt-3"
                >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-(--text-muted)">
                        <h3>Later</h3>
                        <span>Yearly</span>
                    </div>
                    <ul className="divide-y divide-(--border-subtle)">
                        <AnimatePresence initial={false}>
                            {later.map(renderRow)}
                        </AnimatePresence>
                    </ul>
                </Card>
            )}

            <DetailSheet
                isOpen={Boolean(openItem)}
                onClose={() => setOpenId(null)}
                title={openItem?.name ?? "Recurring"}
                subtitle={openItem && RECURRING_TYPE_LABELS[openItem.type]}
                footer={
                    openItem && (onEdit || onDelete) ? (
                        <div className="flex w-full items-center justify-end gap-2">
                            {onDelete && (
                                <Button
                                    variant="secondary"
                                    aria-label={`Delete ${openItem.name}`}
                                    onClick={() => onDelete(openItem)}
                                >
                                    Delete
                                </Button>
                            )}
                            {onEdit && (
                                <Button
                                    variant="primary"
                                    aria-label={`Edit ${openItem.name}`}
                                    leftIcon={<Pencil className="h-4 w-4" />}
                                    onClick={() => onEdit(openItem)}
                                >
                                    Edit
                                </Button>
                            )}
                        </div>
                    ) : undefined
                }
            >
                {openItem && (
                    <div className="space-y-3">
                        {statusBadges(openItem)}
                        {canLink && openDue && (
                            <RecurringTicket
                                item={openItem}
                                dueOn={openDue.dueOn}
                                tone={openDue.paid === null ? "due" : "paid"}
                                label={
                                    openDue.paid === null
                                        ? "Due this month"
                                        : "Paid this month"
                                }
                                detail={
                                    <CurrencyText
                                        amount={openDue.paid ?? openItem.amount}
                                    />
                                }
                            />
                        )}
                        <DetailRows rows={detailRows(openItem)} />
                        {openItem.notes && (
                            <div className="text-sm">
                                <p className="text-(--text-muted)">Notes</p>
                                <p className="wrap-break-word text-(--text-ink)">
                                    {openItem.notes}
                                </p>
                            </div>
                        )}
                        <PaymentHistory
                            item={openItem}
                            onOpen={onOpenPayment}
                        />
                    </div>
                )}
            </DetailSheet>
        </div>
    );
}

export default RecurringTable;
