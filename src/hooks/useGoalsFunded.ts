/**
 * Active goals' funding for the active perspective, from the Roadmap. Waits
 * for everything the figure counts, so it never shows a part-loaded total.
 */

import { useMemo } from "react";
import {
    summarizeGoalsFunded,
    type GoalsFunded,
} from "../lib/roadmap/goalsFunded";
import { useAccountsQuery } from "./finance/accounts";
import { useCreditCardStatementsQuery } from "./finance/cards";
import { useAllExpensesQuery } from "./finance/expenses";
import { useGoalsQuery } from "./finance/goals";
import type { RoadmapState } from "./useRoadmap";

export type GoalsFundedState =
    | { status: "loading" }
    /** Failed, offline, or no active goals. */
    | { status: "none" }
    | ({ status: "ready" } & GoalsFunded);

export function useGoalsFunded(roadmap: RoadmapState): GoalsFundedState {
    const queries = [
        useGoalsQuery(),
        useAccountsQuery("household"),
        useAllExpensesQuery(),
        useCreditCardStatementsQuery(),
    ];
    const isLoading = queries.some((q) => q.isLoading || q.isPlaceholderData);
    const isMissing = queries.some((q) => q.data === undefined);
    const { goals } = roadmap.result;

    return useMemo(() => {
        if (isLoading) return { status: "loading" };
        const funded = isMissing ? null : summarizeGoalsFunded(goals);
        return funded ? { status: "ready", ...funded } : { status: "none" };
    }, [isLoading, isMissing, goals]);
}
