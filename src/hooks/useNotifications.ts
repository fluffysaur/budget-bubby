/**
 * The logged-in member's notifications, for Home and the bell alike, whatever
 * view the app is in. Nothing is listed until every source has settled, so
 * rows never pop in or reorder under the user.
 */

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSafeQueryClient } from "./finance/shared";
import { useSortSummary } from "./finance/sharedHalves";
import { usePiggyBanksQuery } from "./finance/piggy";
import { cachedReminderSource } from "./finance/reminderSource";
import { useLoggedInMember } from "./useLoggedInMember";
import { useNotificationLog } from "./useNotificationLog";
import { useRecapSpent } from "./useRecapSpent";
import { useCurrentMonth, useToday } from "./useCurrentMonth";
import { readSweptMonth, useMonthEndSurplus } from "./useMonthEndSurplus";
import {
    applyNotificationLog,
    buildNotifications,
    type AppNotification,
} from "../lib/notifications";
import { keys } from "../lib/queryKeys";
import { recapWeekFor } from "../lib/bubby/recap";
import { readBubbyStore } from "../lib/bubby/storage";
import { computeRemindersFrom } from "../lib/reminders/engine";
import type { AppReminder } from "../lib/reminders/rules";
import type { NotificationLogEntry } from "../types/finance";

/** Some reminders start at a time of day, so they are checked again often. */
const REMINDERS_STALE_MS = 60_000;

const NO_LOG: NotificationLogEntry[] = [];
const NO_REMINDERS: AppReminder[] = [];

export interface NotificationsState {
    memberId: string;
    notifications: AppNotification[];
    unreadIds: Set<string>;
    isReady: boolean;
    /** The list couldn't load; what is known still shows. */
    error: unknown;
    retry: () => void;
    dismiss: (notification: Pick<AppNotification, "id" | "type">) => void;
    markAllRead: () => void;
}

export function useNotifications(): NotificationsState {
    const queryClient = useSafeQueryClient();
    const { me } = useLoggedInMember();
    const memberId = me?.id ?? "";
    const today = useToday();
    const currentMonth = useCurrentMonth();

    const reminders = useQuery<AppReminder[]>(
        {
            queryKey: keys.notifications.reminders(memberId, today),
            // Dismissals are applied below, so dismissing never recomputes
            queryFn: () =>
                computeRemindersFrom(
                    {
                        ...cachedReminderSource(queryClient),
                        getNotificationLog: async () => NO_LOG,
                    },
                    { memberId },
                ),
            enabled: Boolean(memberId),
            staleTime: REMINDERS_STALE_MS,
        },
        queryClient,
    );
    const { query: log, markRead, dismiss } = useNotificationLog(memberId);
    const inbox = useSortSummary();
    const piggy = usePiggyBanksQuery();
    const surplus = useMonthEndSurplus(currentMonth, {
        perspective: memberId,
        memberId,
    });
    // Decided once per visit (Mon-Wed, until acknowledged)
    const [recapWeek] = useState(() =>
        recapWeekFor(today, readBubbyStore().recapSeenWeek),
    );
    const recap = useRecapSpent(recapWeek, memberId);

    const isReady =
        Boolean(memberId) &&
        !reminders.isPending &&
        !log.isPending &&
        !inbox.isPending &&
        !piggy.isPending &&
        surplus.settled &&
        recap.settled;

    const { visible, unreadIds } = useMemo(() => {
        if (!isReady) return applyNotificationLog([], NO_LOG);
        const hasSurplus =
            surplus.pending && readSweptMonth() !== surplus.lastMonth;
        return applyNotificationLog(
            buildNotifications({
                memberId,
                today,
                reminders: reminders.data ?? NO_REMINDERS,
                inbox: inbox.data,
                surplus: hasSurplus
                    ? {
                          month: surplus.lastMonth,
                          amount: surplus.surplusAmount,
                      }
                    : null,
                piggies: piggy.data?.piggies,
                piggyCoins: piggy.data?.coins,
                recap:
                    recapWeek && recap.spent !== null
                        ? { week: recapWeek, spent: recap.spent }
                        : null,
            }),
            log.data ?? NO_LOG,
        );
    }, [
        isReady,
        memberId,
        today,
        reminders.data,
        log.data,
        inbox.data,
        piggy.data,
        surplus.pending,
        surplus.lastMonth,
        surplus.surplusAmount,
        recapWeek,
        recap.spent,
    ]);

    const { refetch: refetchReminders } = reminders;
    const { refetch: refetchLog } = log;
    const retry = useCallback(() => {
        void refetchReminders();
        void refetchLog();
    }, [refetchReminders, refetchLog]);

    return {
        memberId,
        notifications: visible,
        unreadIds,
        isReady,
        error:
            (reminders.data ? null : reminders.error) ??
            (log.data ? null : log.error),
        retry,
        dismiss: useCallback(
            ({ id, type }) => void dismiss({ key: id, type }),
            [dismiss],
        ),
        markAllRead: useCallback(
            () =>
                void markRead(
                    visible
                        .filter((n) => unreadIds.has(n.id))
                        .map((n) => ({ key: n.id, type: n.type })),
                ),
            [markRead, visible, unreadIds],
        ),
    };
}
