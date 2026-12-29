/**
 * useMemberPaydays - each member's payday from their notification settings.
 * Shares the cached query with useNotificationPrefsRead. Members whose read
 * hasn't settled are left out; a failed read falls back to the default.
 */

import { useEffect } from "react";
import { useQueries } from "@tanstack/react-query";
import { keys } from "../lib/queryKeys";
import { DEFAULT_PAYDAY_DAY } from "../lib/setAside";
import { financeService } from "../services/financeService";
import { useSafeQueryClient } from "./finance/shared";

export function useMemberPaydays(
    memberIds: readonly string[],
): ReadonlyMap<string, number> {
    const queryClient = useSafeQueryClient();
    const queries = useQueries(
        {
            queries: memberIds.map((id) => ({
                queryKey: keys.notificationPrefs.member(id),
                queryFn: () => financeService.getNotificationPreferences(id),
                // Settings may have changed it while this wasn't mounted
                refetchOnMount: "always" as const,
            })),
        },
        queryClient,
    );

    useEffect(() => {
        const handleUpdate = () => {
            for (const id of memberIds) {
                void queryClient.invalidateQueries({
                    queryKey: keys.notificationPrefs.member(id),
                });
            }
        };
        window.addEventListener("notificationPreferencesUpdated", handleUpdate);
        return () =>
            window.removeEventListener(
                "notificationPreferencesUpdated",
                handleUpdate,
            );
    }, [memberIds, queryClient]);

    const paydays = new Map<string, number>();
    queries.forEach((query, index) => {
        if (!query.isSuccess && !query.isError) return;
        paydays.set(
            memberIds[index],
            query.data?.payday_day || DEFAULT_PAYDAY_DAY,
        );
    });
    return paydays;
}
