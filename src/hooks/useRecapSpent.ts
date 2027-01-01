import { useMemo } from "react";
import { useRecurringItemsQuery } from "./finance/budget";
import { useExpensesQuery } from "./finance/expenses";
import {
    recapExpensesFor,
    recapMonths,
    spendBetween,
    type RecapWeek,
} from "../lib/bubby/recap";

/** A member's share of last week's spend, only fetched while a recap is due. */
export function useRecapSpent(
    week: RecapWeek | null,
    memberId?: string,
): { spent: number | null; settled: boolean } {
    const [monthA, monthB] = week ? recapMonths(week) : ["", ""];
    const enabled = week !== null;
    const a = useExpensesQuery({ month: monthA }, { enabled });
    const b = useExpensesQuery(
        { month: monthB },
        { enabled: enabled && monthB !== monthA },
    );
    const { data: recurringItems } = useRecurringItemsQuery();
    return useMemo(() => {
        if (!week) return { spent: null, settled: true };
        const needsB = monthB !== monthA;
        if (a.isError || (needsB && b.isError)) {
            return { spent: null, settled: true };
        }
        if (!a.data || (needsB && !b.data)) {
            return { spent: null, settled: false };
        }
        const all = needsB ? [...a.data, ...(b.data ?? [])] : a.data;
        return {
            spent: spendBetween(
                recapExpensesFor(all, memberId, recurringItems),
                week.start,
                week.end,
            ),
            settled: true,
        };
    }, [
        week,
        memberId,
        recurringItems,
        a.data,
        a.isError,
        b.data,
        b.isError,
        monthA,
        monthB,
    ]);
}
