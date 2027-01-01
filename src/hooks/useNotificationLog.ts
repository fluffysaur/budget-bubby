/**
 * What one member has read and dismissed, shared by Home and the bell. Saved
 * in the notification log, so it follows them to every device. Changes show at
 * once and are undone if the save fails.
 */

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { financeService } from "../services/financeService";
import { emitAppEvent } from "../lib/appEvents";
import { keys } from "../lib/queryKeys";
import { useSafeQueryClient } from "./finance/shared";
import type {
    NotificationLogEntry,
    NotificationLogRef,
} from "../types/finance";

type LogField = "read_at" | "dismissed_at";

const STALE_MS = 60_000;

function setField(
    log: NotificationLogEntry[],
    refs: NotificationLogRef[],
    field: LogField,
    value: string | null,
): NotificationLogEntry[] {
    const byKey = new Map(log.map((entry) => [entry.reminder_key, entry]));
    for (const { key, type } of refs) {
        const entry = byKey.get(key) ?? { reminder_key: key, type };
        byKey.set(key, { ...entry, [field]: value });
    }
    return [...byKey.values()];
}

export function useNotificationLog(memberId: string) {
    const queryClient = useSafeQueryClient();
    const query = useQuery<NotificationLogEntry[]>(
        {
            queryKey: keys.notifications.log(memberId),
            queryFn: () => financeService.getNotificationLog(memberId),
            enabled: Boolean(memberId),
            staleTime: STALE_MS,
        },
        queryClient,
    );

    const save = useCallback(
        async (
            refs: NotificationLogRef[],
            field: LogField,
            errorTitle: string,
            write: () => Promise<void>,
        ) => {
            const queryKey = keys.notifications.log(memberId);
            const patch = (value: string | null) =>
                queryClient.setQueryData<NotificationLogEntry[]>(
                    queryKey,
                    (log) => log && setField(log, refs, field, value),
                );
            // A read already on its way would bring the old state back
            await queryClient.cancelQueries({ queryKey });
            patch(new Date().toISOString());
            try {
                await write();
                if (!queryClient.getQueryData(queryKey)) {
                    void queryClient.invalidateQueries({ queryKey });
                }
            } catch (err) {
                patch(null);
                emitAppEvent("app:error", {
                    title: errorTitle,
                    subtitle:
                        err instanceof Error && err.message
                            ? err.message
                            : "Changes weren't saved. Try again.",
                });
            }
        },
        [memberId, queryClient],
    );

    const markRead = useCallback(
        async (refs: NotificationLogRef[]) => {
            if (!memberId || refs.length === 0) return;
            await save(refs, "read_at", "Update failed", () =>
                financeService.markNotificationsRead(memberId, refs),
            );
        },
        [memberId, save],
    );

    const dismiss = useCallback(
        async (ref: NotificationLogRef) => {
            if (!memberId) return;
            await save([ref], "dismissed_at", "Dismiss failed", () =>
                financeService.dismissNotification(memberId, ref),
            );
        },
        [memberId, save],
    );

    return { query, markRead, dismiss };
}
