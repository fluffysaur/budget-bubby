import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { keys } from "../../lib/queryKeys";
import type { ReminderDataSource } from "../../lib/reminders/engine";
import { financeService } from "../../services/financeService";
import { refreshHistoryForNewRows } from "./budget";

/**
 * The reminder engine's reads, through the same cached queries the pages use,
 * so recomputing reminders after a save only fetches what the save changed.
 */
export function cachedReminderSource(
    queryClient: QueryClient,
): ReminderDataSource {
    const read = <T>(queryKey: QueryKey, queryFn: () => Promise<T>) =>
        queryClient.fetchQuery({ queryKey, queryFn });

    return {
        getNotificationPreferences: (memberId) =>
            read(keys.notificationPrefs.member(memberId), () =>
                financeService.getNotificationPreferences(memberId),
            ),
        getNotificationLog: (memberId) =>
            read(keys.notifications.log(memberId), () =>
                financeService.getNotificationLog(memberId),
            ),
        getAllAccountSnapshots: (perspective) =>
            read(keys.accounts.snapshots(perspective), () =>
                financeService.getAllAccountSnapshots(perspective),
            ),
        getCreditCardStatements: () =>
            read(keys.cards.statements(), () =>
                financeService.getCreditCardStatements(),
            ),
        getCreditCards: () =>
            read(keys.cards.all, () => financeService.getCreditCards()),
        getHouseholdOverview: () =>
            read(keys.overview.all, () =>
                financeService.getHouseholdOverview(),
            ),
        getExpenses: () =>
            read(keys.expenses.every, () => financeService.getExpenses()),
        getRecurringItems: () =>
            read(keys.recurring.all, () => financeService.getRecurringItems()),
        getGoals: () => read(keys.goals.all, () => financeService.getGoals()),
        getDailyCheckins: () =>
            read(keys.dailyCheckins.list(), () =>
                financeService.getDailyCheckins(),
            ),
        getMonthlyBudget: (month, memberId) =>
            read(keys.budget.month(month, memberId), async () => {
                const detail = await financeService.getMonthlyBudget(
                    month,
                    memberId,
                );
                refreshHistoryForNewRows(queryClient, [detail]);
                return detail;
            }),
        getInboxSummary: (memberId) =>
            read(keys.inbox.summary(memberId), () =>
                financeService.getInboxSummary(memberId),
            ),
        getAccounts: (perspective) =>
            read(keys.accounts.list(perspective), () =>
                financeService.getAccounts(perspective),
            ),
        getCategories: () =>
            read(keys.categories.all, () => financeService.getCategories()),
        getMonthlyBudgetHistory: (months) =>
            read(keys.budget.history(months), () =>
                financeService.getMonthlyBudgetHistory(months),
            ),
    };
}
