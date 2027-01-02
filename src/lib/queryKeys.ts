/**
 * Query key registry for every finance query.
 *
 * One factory per domain. Every key starts with `["finance", ...]`, so a domain
 * prefix (for example `keys.expenses.all`) invalidates all of that domain's
 * queries. Do not write `["finance", ...]` literals elsewhere.
 */

import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { ExpenseFilter, Perspective } from "../types/finance";

export const keys = {
    overview: {
        all: ["finance", "household-overview"] as const,
    },
    accounts: {
        all: ["finance", "accounts"] as const,
        list: (perspective?: Perspective) =>
            ["finance", "accounts", perspective ?? "household"] as const,
        snapshotsAll: ["finance", "account-snapshots"] as const,
        snapshots: (perspective?: Perspective) =>
            [
                "finance",
                "account-snapshots",
                perspective ?? "household",
            ] as const,
        /** Whether the database can close accounts and cards yet. */
        closingSupport: ["finance", "closing-support"] as const,
    },
    expenses: {
        /** Every filtered expense list. */
        all: ["finance", "expenses"] as const,
        list: (filter?: ExpenseFilter) =>
            ["finance", "expenses", filter ?? {}] as const,
        /** The unfiltered list. */
        every: ["finance", "all-expenses"] as const,
    },
    goals: {
        all: ["finance", "goals"] as const,
    },
    recurring: {
        all: ["finance", "recurringItems"] as const,
        /** Whether the database can link spends to items yet. */
        linkSupport: ["finance", "spend-link-support"] as const,
    },
    budget: {
        /** Monthly budgets, including the history rows. */
        monthlyAll: ["finance", "monthly-budget"] as const,
        month: (month: string, memberId?: string) =>
            ["finance", "monthly-budget", month, memberId ?? "all"] as const,
        historyAll: ["finance", "monthly-budget", "history"] as const,
        history: (months: string[]) =>
            ["finance", "monthly-budget", "history", months.join(",")] as const,
        detailAll: ["finance", "budget-detail"] as const,
        detail: (
            month: string,
            perspective: Perspective,
            activeMemberId: string | undefined,
            memberIds: string[],
        ) =>
            [
                "finance",
                "budget-detail",
                month,
                perspective,
                activeMemberId,
                memberIds.join(","),
            ] as const,
        baseProfiles: ["finance", "base-profiles"] as const,
        baseAllocationsAll: ["finance", "base-allocations"] as const,
        baseAllocations: (profileId?: string) =>
            ["finance", "base-allocations", profileId ?? "all"] as const,
    },
    categories: {
        all: ["finance", "categories"] as const,
        /** Whether the database can archive categories yet. */
        archiveSupport: ["finance", "category-archive-support"] as const,
        /** Ids nobody ever used, which can be deleted. */
        unused: ["finance", "unused-categories"] as const,
    },
    cards: {
        all: ["finance", "credit-cards"] as const,
        statementsAll: ["finance", "credit-card-statements"] as const,
        statements: (month?: string) =>
            ["finance", "credit-card-statements", month ?? "all"] as const,
    },
    bubbySnacks: {
        all: ["finance", "bubby-snacks"] as const,
    },
    dailyCheckins: {
        all: ["finance", "daily-checkins"] as const,
        list: (memberId?: string) =>
            ["finance", "daily-checkins", memberId ?? "all"] as const,
    },
    bonus: {
        events: ["finance", "bonus-events"] as const,
        splitDefaultAll: ["finance", "bonus-split-default"] as const,
        splitDefault: (memberId?: string) =>
            ["finance", "bonus-split-default", memberId ?? "none"] as const,
    },
    settleUps: {
        all: ["finance", "settle-ups"] as const,
    },
    notificationPrefs: {
        member: (memberId: string) =>
            ["finance", "notification-prefs", memberId] as const,
    },
    notifications: {
        /** Every member's computed reminders (not the log). */
        remindersAll: ["finance", "reminders"] as const,
        reminders: (memberId: string, today: string) =>
            ["finance", "reminders", memberId, today] as const,
        log: (memberId: string) =>
            ["finance", "notification-log", memberId] as const,
    },
    inbox: {
        all: ["finance", "inbox"] as const,
        items: ["finance", "inbox", "items", "pending"] as const,
        confirmed: ["finance", "inbox", "items", "confirmed"] as const,
        summaryAll: ["finance", "inbox", "summary"] as const,
        summary: (memberId?: string) =>
            ["finance", "inbox", "summary", memberId ?? "household"] as const,
        rules: ["finance", "inbox", "rules"] as const,
        tokens: (memberId?: string) =>
            ["finance", "inbox", "tokens", memberId ?? "me"] as const,
    },
    sharedHalves: {
        all: ["finance", "shared-halves"] as const,
        unsorted: (memberId: string, since: string, categoryIds: string[]) =>
            [
                "finance",
                "shared-halves",
                "unsorted",
                memberId,
                since,
                categoryIds.join(","),
            ] as const,
        rules: (memberId: string) =>
            ["finance", "shared-halves", "rules", memberId] as const,
    },
    miles: {
        all: ["finance", "miles"] as const,
        pools: ["finance", "miles", "pools"] as const,
        transfers: ["finance", "miles", "transfers"] as const,
        goals: ["finance", "miles", "goals"] as const,
    },
    piggy: {
        all: ["finance", "piggy"] as const,
    },
} as const;

/** Every finance query. */
export const ALL_FINANCE_KEY = ["finance"] as const;

export type InvalidationDomain =
    | "expenses"
    | "budget"
    | "accounts"
    | "goals"
    | "recurring"
    | "categories"
    | "cards"
    | "bonus"
    | "miles"
    | "piggy";

/**
 * Query keys to refresh when a domain changes: the domain's own keys plus the
 * keys of dependent domains. Add a dependency here and every mutation of the
 * domain picks it up.
 */
export const INVALIDATION_MAP: Record<InvalidationDomain, readonly QueryKey[]> =
    {
        expenses: [
            keys.expenses.all,
            keys.settleUps.all,
            keys.expenses.every,
            keys.sharedHalves.all,
            // Recurring items carry the spends linked to them
            keys.recurring.all,
            keys.overview.all,
            keys.budget.monthlyAll,
            keys.budget.detailAll,
        ],
        budget: [
            keys.budget.monthlyAll,
            keys.budget.detailAll,
            keys.budget.baseProfiles,
            keys.budget.baseAllocationsAll,
            keys.overview.all,
        ],
        accounts: [
            keys.accounts.all,
            keys.accounts.snapshotsAll,
            keys.overview.all,
        ],
        goals: [keys.goals.all, keys.overview.all],
        recurring: [
            keys.recurring.all,
            keys.overview.all,
            keys.budget.monthlyAll,
            keys.budget.detailAll,
        ],
        // Archiving also moves budget shares and recurring items
        categories: [
            keys.categories.all,
            keys.categories.unused,
            keys.expenses.all,
            keys.expenses.every,
            keys.sharedHalves.all,
            keys.recurring.all,
            keys.budget.monthlyAll,
            keys.budget.detailAll,
            keys.budget.baseProfiles,
            keys.budget.baseAllocationsAll,
            keys.overview.all,
        ],
        cards: [keys.cards.all, keys.cards.statementsAll],
        bonus: [
            keys.bonus.events,
            keys.bonus.splitDefaultAll,
            keys.budget.monthlyAll,
            keys.budget.detailAll,
            keys.overview.all,
        ],
        miles: [keys.miles.all],
        piggy: [keys.piggy.all],
    };

/**
 * Invalidate a domain and everything that depends on it (including inactive
 * cached queries). Reminders are computed from every domain's queries, so they
 * go last, once those are marked stale.
 */
export function invalidateDomain(
    queryClient: QueryClient,
    domain: InvalidationDomain,
): void {
    for (const queryKey of INVALIDATION_MAP[domain]) {
        void queryClient.invalidateQueries({ queryKey, refetchType: "all" });
    }
    void queryClient.invalidateQueries({
        queryKey: keys.notifications.remindersAll,
    });
}
