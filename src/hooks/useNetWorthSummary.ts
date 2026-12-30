/**
 * Net worth and its 6-month shape for the active perspective. Shared by the
 * Accounts menu and page so both show the same header.
 */

import { useMemo } from "react";
import { useHousehold } from "../context/HouseholdContext";
import { calculateFilteredNetWorth } from "../lib/accountTypeFilter";
import {
    calculateCardDebt,
    calculateMonthlyBalanceTrends,
    filterStatementsForPerspective,
} from "../lib/financialFormulas";
import { useAccountSnapshotsQuery, useAccountsQuery } from "./finance/accounts";
import { useCreditCardStatementsQuery } from "./finance/cards";
import { useCurrentMonth } from "./useCurrentMonth";

const MONTHS = 6;

export type NetWorthSummary =
    | { status: "loading" }
    /** Failed, offline, or no accounts yet. */
    | { status: "none" }
    | {
          status: "ready";
          amount: number;
          cardDebt: number;
          /** Month-end net worth, oldest first; one point without history. */
          points: number[];
      };

export function useNetWorthSummary(): NetWorthSummary {
    const { perspective, activeMember } = useHousehold();
    const month = useCurrentMonth();
    const accounts = useAccountsQuery(perspective);
    const statements = useCreditCardStatementsQuery();
    const snapshots = useAccountSnapshotsQuery(perspective);
    const memberId = activeMember?.id;

    return useMemo(() => {
        // Placeholder accounts belong to the previous perspective
        if (
            accounts.isLoading ||
            accounts.isPlaceholderData ||
            statements.isLoading
        ) {
            return { status: "loading" };
        }
        if (!accounts.data?.length || !statements.data) {
            return { status: "none" };
        }
        const visible = filterStatementsForPerspective(
            statements.data,
            perspective,
            memberId,
        );
        const cardDebt = calculateCardDebt(visible, month);
        return {
            status: "ready",
            amount: calculateFilteredNetWorth(accounts.data, [], cardDebt),
            cardDebt,
            // The figure doesn't need history, so it never waits for it
            points:
                snapshots.data && !snapshots.isPlaceholderData
                    ? calculateMonthlyBalanceTrends(
                          accounts.data,
                          snapshots.data,
                          MONTHS,
                          month,
                          visible,
                      ).map((p) => p.netWorth)
                    : [],
        };
    }, [
        accounts.data,
        accounts.isLoading,
        accounts.isPlaceholderData,
        statements.data,
        statements.isLoading,
        snapshots.data,
        snapshots.isPlaceholderData,
        perspective,
        memberId,
        month,
    ]);
}
