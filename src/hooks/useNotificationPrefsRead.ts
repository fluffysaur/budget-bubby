/**
 * useNotificationPrefsRead - read-only notification preferences for one
 * member, shared by the category-limit toast and the Home alerts carousel
 * (one cached query). The Settings page keeps its own editable hook; saving
 * there dispatches 'notificationPreferencesUpdated', which refetches this.
 */

import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { financeService } from "../services/financeService";
import { keys } from "../lib/queryKeys";
import { getDefaultNotificationPreferences } from "../lib/notificationDefaults";
import { useSafeQueryClient } from "./finance/shared";
import type { NotificationPreferences } from "../types/finance";

export interface NotificationPrefsRead {
    /** Loaded preferences, or the defaults until they load (or if they fail). */
    prefs: NotificationPreferences;
    /**
     * True once the read has settled (loaded, failed, or nothing to load for a
     * missing member). Gate UI that depends on a threshold on this.
     */
    isReady: boolean;
}

export function useNotificationPrefsRead(
    memberId: string,
): NotificationPrefsRead {
    const queryClient = useSafeQueryClient();
    const query = useQuery(
        {
            queryKey: keys.notificationPrefs.member(memberId),
            queryFn: () => financeService.getNotificationPreferences(memberId),
            enabled: Boolean(memberId),
        },
        queryClient,
    );
    const { refetch } = query;

    useEffect(() => {
        if (!memberId) return;
        const handleUpdate = () => void refetch();
        window.addEventListener("notificationPreferencesUpdated", handleUpdate);
        return () =>
            window.removeEventListener(
                "notificationPreferencesUpdated",
                handleUpdate,
            );
    }, [memberId, refetch]);

    const defaults = useMemo(
        () => getDefaultNotificationPreferences(memberId),
        [memberId],
    );

    return {
        prefs: query.data ?? defaults,
        isReady: !memberId || query.isSuccess || query.isError,
    };
}
