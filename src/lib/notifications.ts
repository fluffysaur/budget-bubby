/**
 * The one list of notifications behind both Home and the bell. Pure: turns
 * the member's reminders, plus the few things only the app shows (captures to
 * sort, piggy news, last month's surplus, the weekly recap), into ordered rows.
 *
 * Each `id` is the key its read and dismissed state is stored under in the
 * notification log. It changes when the content is worth showing again (a bill
 * goes overdue, a category goes from near to over), so a dismissal lasts until
 * then, on every device.
 */

import { formatSGD } from "./currency";
import { MONTH_NAMES_SHORT, formatShortDate } from "./dateUtils";
import { findFullCrossingCoin, piggyTotal } from "./piggyBank";
import { getReminderUrl } from "./reminders/engine";
import type { AppReminder, ReminderType } from "./reminders/rules";
import { sectionPagePath } from "./sectionPaths";
import type { RecapWeek } from "./bubby/recap";
import type {
    InboxSummary,
    NotificationLogEntry,
    PiggyBank,
    PiggyCoin,
} from "../types/finance";

export type NotificationType =
    | ReminderType
    | "to_sort"
    | "surplus"
    | "piggy_full"
    | "piggy_smashed"
    | "recap";

/** What tapping a notification does. */
export type NotificationAction =
    | { kind: "sort" }
    | { kind: "add-expense" }
    | { kind: "pay"; cardId: string; month: string }
    | { kind: "bank-surplus"; month: string; amount: number }
    | { kind: "recap" }
    | { kind: "open"; path: string };

export interface AppNotification {
    id: string;
    type: NotificationType;
    /** "needs" asks the member to do something; "updates" is news. */
    group: "needs" | "updates";
    title: string;
    meta: string;
    cta: string;
    action: NotificationAction;
    /** Only "To sort" can't be: it leaves once everything is sorted. */
    canDismiss: boolean;
}

interface Ranked extends AppNotification {
    rank: number;
    /** Within a rank, lowest first. */
    order: number;
}

/** Lowest first. Everything in "needs" comes before "updates". */
const RANK = {
    toSort: 0,
    billNow: 1,
    overBudget: 2,
    billSoon: 3,
    nearBudget: 4,
    settle: 5,
    setAside: 6,
    budgetReview: 7,
    balances: 8,
    statement: 9,
    surplus: 10,
    checkin: 11,
    // Updates
    partner: 20,
    recurring: 21,
    goal: 22,
    piggy: 23,
    recap: 24,
} as const;

const FIRST_UPDATE_RANK = RANK.partner;

const REMINDER_RANK: Record<
    Exclude<ReminderType, "inbox_pending">,
    { rank: number; cta: string }
> = {
    credit_card_due: { rank: RANK.billSoon, cta: "Pay" },
    budget_limit: { rank: RANK.nearBudget, cta: "Review" },
    settlement_due: { rank: RANK.settle, cta: "Settle" },
    allocation_funding: { rank: RANK.setAside, cta: "View" },
    monthly_budget_review: { rank: RANK.budgetReview, cta: "Review" },
    balance_update: { rank: RANK.balances, cta: "Update" },
    credit_card_missing_stmt: { rank: RANK.statement, cta: "View" },
    daily_checkin: { rank: RANK.checkin, cta: "Add" },
    partner_shared_spend: { rank: RANK.partner, cta: "View" },
    recurring_bill_due: { rank: RANK.recurring, cta: "View" },
    goal_pacing: { rank: RANK.goal, cta: "View" },
};

const text = (value: unknown): string | undefined =>
    typeof value === "string" ? value : undefined;
const number = (value: unknown): number =>
    typeof value === "number" ? value : 0;

function reminderAction(reminder: AppReminder): NotificationAction {
    if (reminder.type === "daily_checkin") return { kind: "add-expense" };
    const cardId = text(reminder.data?.cardId);
    const month = text(reminder.data?.month);
    if (reminder.type === "credit_card_due" && cardId && month) {
        return { kind: "pay", cardId, month };
    }
    return { kind: "open", path: getReminderUrl(reminder) };
}

function fromReminder(reminder: AppReminder): Ranked | null {
    // "To sort" covers captures all day, not only from the check-in time
    if (reminder.type === "inbox_pending") return null;
    const base = REMINDER_RANK[reminder.type];
    let { rank } = base;
    let order = 0;
    if (reminder.type === "credit_card_due") {
        order = number(reminder.data?.daysUntilDue);
        if (order <= 1) rank = RANK.billNow;
    } else if (reminder.type === "budget_limit") {
        order = -number(reminder.data?.over);
        if (reminder.severity === "alert") rank = RANK.overBudget;
    } else if (
        reminder.type === "settlement_due" &&
        reminder.actionLabel === "View"
    ) {
        // Your partner owes you: nothing for you to do
        rank = RANK.partner;
    }
    return {
        id: reminder.id,
        type: reminder.type,
        group: rank < FIRST_UPDATE_RANK ? "needs" : "updates",
        title: reminder.row?.title ?? reminder.title,
        meta: reminder.row?.meta ?? reminder.message,
        cta: reminder.row?.cta ?? base.cta,
        action: reminderAction(reminder),
        canDismiss: true,
        rank,
        order,
    };
}

/** A card's due bill already says its statement is waiting. */
function withoutRepeatedStatements(reminders: AppReminder[]): AppReminder[] {
    const due = new Set(
        reminders
            .filter((r) => r.type === "credit_card_due")
            .map((r) => `${text(r.data?.cardId)}:${text(r.data?.month)}`),
    );
    return reminders.filter(
        (r) =>
            r.type !== "credit_card_missing_stmt" ||
            !due.has(`${text(r.data?.cardId)}:${text(r.data?.month)}`),
    );
}

const SMASH_WINDOW_MS = 14 * 86_400_000;

/**
 * News about a shared piggy for the member who didn't cause it: it reached its
 * target, or was smashed in the last 14 days.
 */
function piggyNotifications(
    piggies: readonly PiggyBank[],
    coins: readonly PiggyCoin[],
    memberId: string,
    today: string,
): Ranked[] {
    const todayEndMs = Date.parse(`${today}T23:59:59.999+08:00`);
    const path = sectionPagePath("plan", "piggy");
    const rows: Ranked[] = [];
    const add = (
        piggy: PiggyBank,
        type: "piggy_full" | "piggy_smashed",
        key: string,
        meta: string,
    ) =>
        rows.push({
            id: `${type}-${piggy.id}-${key}`,
            type,
            group: "updates",
            title: piggy.name,
            meta,
            cta: "View",
            action: { kind: "open", path },
            canDismiss: true,
            rank: RANK.piggy,
            order: 0,
        });

    for (const piggy of piggies) {
        if (piggy.owner_id !== null) continue;
        const total = formatSGD(piggyTotal(coins, piggy.id));
        if (piggy.smashed_at) {
            const smashedMs = Date.parse(piggy.smashed_at);
            if (
                piggy.smashed_by &&
                piggy.smashed_by !== memberId &&
                todayEndMs - smashedMs <= SMASH_WINDOW_MS
            ) {
                add(
                    piggy,
                    "piggy_smashed",
                    piggy.smashed_at,
                    `${total} smashed ${formatShortDate(piggy.smashed_at)}`,
                );
            }
            continue;
        }
        const crossing = findFullCrossingCoin(piggy, coins);
        if (crossing?.member_id && crossing.member_id !== memberId) {
            add(piggy, "piggy_full", crossing.id, `Full with ${total}`);
        }
    }
    return rows;
}

export interface NotificationInputs {
    memberId: string;
    /** 'YYYY-MM-DD', Singapore time. */
    today: string;
    reminders: AppReminder[];
    inbox?: InboxSummary | null;
    /** Last month's unbanked surplus, when there is one. */
    surplus?: { month: string; amount: number } | null;
    piggies?: readonly PiggyBank[];
    piggyCoins?: readonly PiggyCoin[];
    /** The weekly recap, when one is due (Mon-Wed). */
    recap?: { week: RecapWeek; spent: number } | null;
}

/** Every notification, most urgent first (dismissals not applied). */
export function buildNotifications({
    memberId,
    today,
    reminders,
    inbox,
    surplus,
    piggies = [],
    piggyCoins = [],
    recap,
}: NotificationInputs): AppNotification[] {
    const rows: Ranked[] = withoutRepeatedStatements(reminders)
        .map(fromReminder)
        .filter((n) => n !== null);

    if (inbox?.available && inbox.pendingCount > 0) {
        rows.push({
            // One a day, so a busy day doesn't count as new again and again
            id: `to-sort-${memberId}-${today}`,
            type: "to_sort",
            group: "needs",
            title: `${inbox.pendingCount} to sort`,
            meta: `${formatSGD(inbox.pendingTotalSgd)} waiting`,
            cta: "Sort",
            action: { kind: "sort" },
            canDismiss: false,
            rank: RANK.toSort,
            order: 0,
        });
    }
    if (surplus && surplus.amount > 0) {
        rows.push({
            id: surplusNotificationId(memberId, surplus.month),
            type: "surplus",
            group: "needs",
            title: "Month-End Surplus",
            meta: `${formatSGD(surplus.amount)} from ${MONTH_NAMES_SHORT[Number(surplus.month.slice(5, 7)) - 1]}`,
            cta: "Bank",
            action: { kind: "bank-surplus", ...surplus },
            canDismiss: true,
            rank: RANK.surplus,
            order: 0,
        });
    }
    rows.push(...piggyNotifications(piggies, piggyCoins, memberId, today));
    if (recap) {
        rows.push({
            id: recapNotificationId(memberId, recap.week),
            type: "recap",
            group: "updates",
            title: "Last week",
            meta: `${formatSGD(recap.spent)} spent`,
            cta: "See",
            action: { kind: "recap" },
            canDismiss: true,
            rank: RANK.recap,
            order: 0,
        });
    }

    return rows
        .sort((a, b) => a.rank - b.rank || a.order - b.order)
        .map(({ rank: _rank, order: _order, ...row }) => row);
}

export function surplusNotificationId(memberId: string, month: string): string {
    return `surplus-${memberId}-${month}`;
}

export function recapNotificationId(memberId: string, week: RecapWeek): string {
    return `recap-${memberId}-${week.start}`;
}

/** Leaves out what the member dismissed, and says which are new to them. */
export function applyNotificationLog(
    notifications: AppNotification[],
    log: readonly NotificationLogEntry[],
): { visible: AppNotification[]; unreadIds: Set<string> } {
    const entries = new Map(log.map((e) => [e.reminder_key, e]));
    const visible = notifications.filter(
        (n) => !n.canDismiss || !entries.get(n.id)?.dismissed_at,
    );
    return {
        visible,
        unreadIds: new Set(
            visible.filter((n) => !entries.get(n.id)?.read_at).map((n) => n.id),
        ),
    };
}
