/**
 * Home alerts: pure logic behind the Home alerts carousel.
 *
 * Each alert is one slide with a stable `id` and a content `signature`. A
 * dismissed alert stays hidden until its signature changes (a category goes
 * from near to over, a statement amount changes or goes overdue, more captures
 * arrive than were dismissed, a new recap week). Category and bill ids carry
 * the perspective, so a dismissal made in one view never hides (or revives)
 * a slide in another. Dismissals are kept per device in localStorage as
 * `{ [id]: signature }`, newest update last, capped at 50 entries.
 */

import type { CardCycle } from "./creditCardCycles";
import { computeCategoryLimitAlerts } from "./categoryLimitAlerts";
import { formatDisplayDate } from "./dateUtils";
import type { RecapWeek } from "./bubby/recap";
import { findFullCrossingCoin, piggyTotal } from "./piggyBank";
import { readJson } from "./schemas/storage";
import { stringRecordSchema } from "./schemas/stores";
import type {
    MonthlyBudgetCategoryDetail,
    PiggyBank,
    PiggyCoin,
} from "../types/finance";

export type HomeAlertKind =
    | "cap-over"
    | "bill"
    | "cap-near"
    | "inbox"
    | "piggy-full"
    | "piggy-smashed"
    | "recap";

export type HomeAlertFigure =
    { kind: "money"; amount: number | null } | { kind: "count"; value: number };

export interface HomeAlert {
    /** Stable across renders and sessions. */
    id: string;
    kind: HomeAlertKind;
    /** Changes whenever the content is worth showing again. */
    signature: string;
    /** What the alert is about: a category, card or source name. */
    title: string;
    /** One short line of context under the title (a date or a %). */
    meta: string;
    figure: HomeAlertFigure;
    /** Short word under or beside the figure ("over", "left", "due"). */
    caption: string;
    cta: string;
    categoryId?: string;
    cycle?: CardCycle;
    week?: RecapWeek;
    piggyId?: string;
}

/** Urgency: inbox, over-cap, card bills, near-cap, piggy updates, recap. */
export const KIND_RANK: Record<HomeAlertKind, number> = {
    inbox: 0,
    "cap-over": 1,
    bill: 2,
    "cap-near": 3,
    "piggy-full": 4,
    "piggy-smashed": 5,
    recap: 6,
};

export const MAX_CATEGORY_ALERTS = 5;
export const MAX_DISMISSED_ENTRIES = 50;
export const DISMISSED_STORAGE_KEY = "bb_home_alerts_dismissed_v1";

export interface HomeAlertsInput {
    categories: MonthlyBudgetCategoryDetail[];
    /** Notification preference (default 80). */
    warningPct?: number;
    /** Budget month, 'YYYY-MM'. */
    month: string;
    /** Perspective the alerts are for (household or a member id). */
    scope: string;
    /** Unpaid card cycles, already filtered for the perspective. */
    cycles: CardCycle[];
    inboxPending: number;
    /** Weekly recap, when one is due (Mon-Wed). */
    recap: {
        week: RecapWeek;
        spent: number;
        weeklyBudget?: number | null;
    } | null;
    piggies?: readonly PiggyBank[];
    piggyCoins?: readonly PiggyCoin[];
    currentMemberId?: string | null;
    /** SGT date 'YYYY-MM-DD' for recency window on smashed piggy alerts. */
    today?: string;
}

export function buildCategoryAlerts(
    categories: MonthlyBudgetCategoryDetail[],
    warningPct: number | undefined,
    month: string,
    scope: string,
): HomeAlert[] {
    const { exceededAlerts, coveredAlerts, warningAlerts } =
        computeCategoryLimitAlerts(categories, warningPct);

    const byOver = (a: { over: number }, b: { over: number }) =>
        b.over - a.over;
    const over: HomeAlert[] = [
        ...[...exceededAlerts].sort(byOver).map((a) => ({
            a,
            status: "over",
        })),
        ...[...coveredAlerts].sort(byOver).map((a) => ({
            a,
            status: "covered",
        })),
    ].map(({ a, status }) => ({
        id: `cap:${scope}:${a.id}`,
        kind: "cap-over" as const,
        signature: `${status}|${month}`,
        title: a.name,
        meta: "Over its monthly cap",
        figure: { kind: "money" as const, amount: Math.max(0, a.over) },
        caption: "over",
        cta: "Review",
        categoryId: a.id,
    }));

    const near: HomeAlert[] = [...warningAlerts]
        .sort((a, b) => b.percentage - a.percentage)
        .map((a) => ({
            id: `cap:${scope}:${a.id}`,
            kind: "cap-near" as const,
            signature: `near|${month}`,
            title: a.name,
            meta: `${a.percentage}% of cap used`,
            figure: { kind: "money" as const, amount: Math.max(0, a.left) },
            caption: "left",
            cta: "Review",
            categoryId: a.id,
        }));

    // Most urgent first, then trim to the cap
    return [...over, ...near].slice(0, MAX_CATEGORY_ALERTS);
}

export function buildBillAlerts(
    cycles: CardCycle[],
    scope: string,
): HomeAlert[] {
    return cycles.map((cycle) => ({
        id: `bill:${scope}:${cycle.key}`,
        kind: "bill" as const,
        signature: `${cycle.key}|${cycle.amount ?? "pending"}|${
            cycle.daysUntilDue < 0 ? "overdue" : "due"
        }`,
        title: cycle.card.name,
        meta: `${
            cycle.daysUntilDue < 0 ? "Was due" : "Due"
        } ${formatDisplayDate(cycle.dueDate)}`,
        figure: { kind: "money" as const, amount: cycle.amount },
        caption: cycle.daysUntilDue < 0 ? "overdue" : "due",
        cta: "Pay",
        cycle,
    }));
}

export function buildInboxAlert(pending: number): HomeAlert[] {
    if (pending <= 0) return [];
    return [
        {
            id: "inbox",
            kind: "inbox",
            signature: String(pending),
            title: "Auto-logged",
            meta: "Captures waiting in Inbox",
            figure: { kind: "count", value: pending },
            caption: "to sort",
            cta: "Sort Now",
        },
    ];
}

export function buildRecapAlert(recap: HomeAlertsInput["recap"]): HomeAlert[] {
    if (!recap) return [];
    const { week, spent, weeklyBudget } = recap;
    const meta =
        weeklyBudget && weeklyBudget > 0
            ? `${Math.round((spent / weeklyBudget) * 100)}% of weekly budget`
            : "Your weekly recap";
    return [
        {
            id: "recap",
            kind: "recap",
            signature: week.start,
            title: "Last week",
            meta,
            figure: { kind: "money", amount: spent },
            caption: "spent",
            cta: "See Recap",
            week,
        },
    ];
}

/** Stable sort by urgency; within a kind the builders' order is kept. */
export function sortHomeAlerts(alerts: HomeAlert[]): HomeAlert[] {
    return alerts
        .map((alert, index) => ({ alert, index }))
        .sort(
            (x, y) =>
                KIND_RANK[x.alert.kind] - KIND_RANK[y.alert.kind] ||
                x.index - y.index,
        )
        .map(({ alert }) => alert);
}

const SMASH_ALERT_WINDOW_MS = 14 * 86_400_000;

/**
 * Shared piggy partner alerts: notifies the other member when a shared piggy
 * reaches its target or is smashed (within 14 days).
 */
export function buildPiggyAlerts(
    piggies: readonly PiggyBank[] = [],
    coins: readonly PiggyCoin[] = [],
    currentMemberId: string | null | undefined,
    todayIso?: string,
): HomeAlert[] {
    if (!currentMemberId || piggies.length === 0) return [];
    const todayEndMs = todayIso
        ? Date.parse(`${todayIso}T23:59:59.999+08:00`)
        : Date.now();
    const alerts: HomeAlert[] = [];

    for (const piggy of piggies) {
        if (piggy.owner_id !== null) continue;
        const total = piggyTotal(coins, piggy.id);

        if (piggy.smashed_at) {
            if (!piggy.smashed_by || piggy.smashed_by === currentMemberId) {
                continue;
            }
            const smashedMs = Date.parse(piggy.smashed_at);
            if (
                Number.isFinite(smashedMs) &&
                todayEndMs - smashedMs <= SMASH_ALERT_WINDOW_MS
            ) {
                alerts.push({
                    id: `piggy-smashed:${piggy.id}`,
                    kind: "piggy-smashed",
                    signature: `smashed|${piggy.id}|${piggy.smashed_at}`,
                    title: piggy.name,
                    meta: `Smashed ${formatDisplayDate(piggy.smashed_at)}`,
                    figure: { kind: "money", amount: total },
                    caption: "smashed",
                    cta: "View",
                    piggyId: piggy.id,
                });
            }
            continue;
        }

        const crossing = findFullCrossingCoin(piggy, coins);
        if (
            crossing &&
            crossing.member_id &&
            crossing.member_id !== currentMemberId
        ) {
            alerts.push({
                id: `piggy-full:${piggy.id}`,
                kind: "piggy-full",
                signature: `full|${piggy.id}|${crossing.id}`,
                title: piggy.name,
                meta: "Shared piggy is full",
                figure: { kind: "money", amount: total },
                caption: "saved",
                cta: "Open",
                piggyId: piggy.id,
            });
        }
    }

    return alerts;
}

/** Every active alert, ordered by urgency (dismissals not applied). */
export function buildHomeAlerts(input: HomeAlertsInput): HomeAlert[] {
    return sortHomeAlerts([
        ...buildCategoryAlerts(
            input.categories,
            input.warningPct,
            input.month,
            input.scope,
        ),
        ...buildBillAlerts(input.cycles, input.scope),
        ...buildInboxAlert(input.inboxPending),
        ...buildPiggyAlerts(
            input.piggies,
            input.piggyCoins,
            input.currentMemberId,
            input.today,
        ),
        ...buildRecapAlert(input.recap),
    ]);
}

export type DismissedAlerts = Record<string, string>;

/**
 * Hides alerts dismissed at their current signature. The inbox alert is
 * hidden while its pending count is at or below the dismissed count, so it
 * only returns when more captures arrive.
 */
export function filterDismissed(
    alerts: HomeAlert[],
    dismissed: DismissedAlerts,
): HomeAlert[] {
    return alerts.filter((a) => {
        const stored = dismissed[a.id];
        if (stored === undefined) return true;
        if (a.kind === "inbox" && a.figure.kind === "count") {
            const dismissedCount = Number(stored);
            return !(
                Number.isFinite(dismissedCount) &&
                a.figure.value <= dismissedCount
            );
        }
        return stored !== a.signature;
    });
}

/**
 * Whether `next` holds something worth going back to the first slide for: a
 * new alert, one whose content changed, or more captures to sort. Alerts that
 * leave and captures that get sorted don't count, and neither does the first
 * load (`prev` empty), which already starts at the first slide.
 */
export function hasNewAlert(prev: HomeAlert[], next: HomeAlert[]): boolean {
    if (prev.length === 0) return false;
    const before = new Map(prev.map((a) => [a.id, a]));
    return next.some((a) => {
        const old = before.get(a.id);
        if (!old) return true;
        if (a.figure.kind === "count" && old.figure.kind === "count") {
            return a.figure.value > old.figure.value;
        }
        return a.signature !== old.signature;
    });
}

/**
 * Records a dismissal. The entry is deleted then re-added so the cap evicts
 * by last update, not first insertion.
 */
export function addDismissal(
    dismissed: DismissedAlerts,
    alert: HomeAlert,
): DismissedAlerts {
    const next = { ...dismissed };
    delete next[alert.id];
    next[alert.id] = alert.signature;
    return pruneDismissed(next);
}

/**
 * Keeps the most recently updated entries. Entries are never dropped just
 * because their slide's signature currently differs: that would revive them
 * when the perspective switches and back, or while data is still loading.
 */
export function pruneDismissed(dismissed: DismissedAlerts): DismissedAlerts {
    const entries = Object.entries(dismissed);
    if (entries.length <= MAX_DISMISSED_ENTRIES) return dismissed;
    return Object.fromEntries(entries.slice(-MAX_DISMISSED_ENTRIES));
}

/**
 * Lowers the dismissed inbox count to the current pending count, so captures
 * that arrive after the inbox was cleared bring the slide back. Returns the
 * same object when nothing changes.
 */
export function ratchetInboxDismissal(
    dismissed: DismissedAlerts,
    pending: number,
): DismissedAlerts {
    const stored = dismissed.inbox;
    if (stored === undefined) return dismissed;
    const count = Number(stored);
    if (!Number.isFinite(count) || pending >= count) return dismissed;
    return { ...dismissed, inbox: String(pending) };
}

export function readDismissedAlerts(): DismissedAlerts {
    return readJson(DISMISSED_STORAGE_KEY, stringRecordSchema, {});
}

export function writeDismissedAlerts(dismissed: DismissedAlerts): void {
    try {
        window.localStorage.setItem(
            DISMISSED_STORAGE_KEY,
            JSON.stringify(dismissed),
        );
    } catch {
        // Storage unavailable: dismissals last for this session only
    }
}
