/**
 * The household's snack collection: bubby_snacks rows merged with this
 * device's local snacks (the DB copy wins for a week both have).
 *
 * Local snacks the DB doesn't have yet are uploaded whenever the DB list
 * loads. That one rule covers uploading collections from before the table,
 * snacks earned offline and saves that failed. Until the live DB has the
 * table, `available: false` leaves the local collection as it was.
 */

import { useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { keys } from "../lib/queryKeys";
import { financeService } from "../services/financeService";
import type { BubbySnack } from "../types/finance";

const EMPTY: readonly BubbySnack[] = [];

/** Union by week, DB entries first, in collection order. */
export function mergeSnacks(
    remote: readonly BubbySnack[],
    local: readonly BubbySnack[],
): BubbySnack[] {
    const weeks = new Set(remote.map((s) => s.week));
    return [...remote, ...local.filter((s) => !weeks.has(s.week))];
}

export function useBubbySnacks(local: readonly BubbySnack[]): BubbySnack[] {
    const queryClient = useQueryClient();
    const { data } = useQuery({
        queryKey: keys.bubbySnacks.all,
        queryFn: () => financeService.getBubbySnacks(),
        staleTime: 60_000,
        refetchOnWindowFocus: true,
    });
    const remote = data?.available ? data.snacks : undefined;
    const uploadingRef = useRef(false);

    useEffect(() => {
        if (!remote || uploadingRef.current) return;
        const saved = new Set(remote.map((s) => s.week));
        const missing = local.filter((s) => !saved.has(s.week));
        if (missing.length === 0) return;
        uploadingRef.current = true;
        financeService
            .addBubbySnacks(missing)
            .then((ok) => {
                if (ok) {
                    void queryClient.invalidateQueries({
                        queryKey: keys.bubbySnacks.all,
                    });
                }
            })
            .catch((err) => {
                // Stays local; retried the next time the list loads
                console.debug("Snack upload skipped:", err);
            })
            .finally(() => {
                uploadingRef.current = false;
            });
    }, [remote, local, queryClient]);

    return useMemo(() => mergeSnacks(remote ?? EMPTY, local), [remote, local]);
}
