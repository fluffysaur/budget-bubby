import { useEffect, useMemo, useReducer, useRef } from "react";
import {
    bulkReducer,
    createInitialState,
    groupRowsByDay,
    isRowBlank,
    summarise,
    type BulkState,
    type BulkAction,
    type BulkRow,
    type BulkSummary,
    type DayGroup,
} from "../../../lib/bulkAddRows";
import { getTodayDateString } from "../../../lib/dateUtils";

interface Options {
    isOpen: boolean;
    resolvedPayerId: string;
    isSharedDefault: boolean;
    defaultPayerId?: string;
    defaultShared?: boolean;
}

export interface UseBulkAddRows {
    state: BulkState;
    dispatch: React.Dispatch<BulkAction>;
    summary: BulkSummary;
    /** Rows by day, newest first. */
    groups: DayGroup[];
    /** Rows in display order (group by group). */
    orderedRows: BulkRow[];
    /** Rows with content: what Cancel would discard. */
    filledCount: number;
    isDirty: boolean;
    foreignCurrencies: string[];
}

/** Row state for Bulk Add: reducer, derived summary, reset on open. */
export function useBulkAddRows({
    isOpen,
    resolvedPayerId,
    isSharedDefault,
    defaultPayerId,
    defaultShared,
}: Options): UseBulkAddRows {
    const [state, dispatch] = useReducer(bulkReducer, undefined, () =>
        createInitialState({
            payerId: resolvedPayerId,
            date: getTodayDateString(),
            isShared: isSharedDefault,
        }),
    );

    const prevIsOpenRef = useRef(false);
    const prevPayerPropRef = useRef(defaultPayerId);
    const prevSharedPropRef = useRef(defaultShared);

    useEffect(() => {
        const justOpened = isOpen && !prevIsOpenRef.current;
        const propsChanged =
            defaultPayerId !== prevPayerPropRef.current ||
            defaultShared !== prevSharedPropRef.current;
        if (justOpened || (isOpen && propsChanged)) {
            dispatch({
                type: "reset",
                payerId: resolvedPayerId,
                date: getTodayDateString(),
                isShared: isSharedDefault,
            });
        } else if (isOpen && !state.payerId && resolvedPayerId) {
            dispatch({
                type: "setPayer",
                payerId: resolvedPayerId,
            });
        }
        prevIsOpenRef.current = isOpen;
        prevPayerPropRef.current = defaultPayerId;
        prevSharedPropRef.current = defaultShared;
    }, [
        isOpen,
        defaultPayerId,
        defaultShared,
        resolvedPayerId,
        isSharedDefault,
        state.payerId,
    ]);

    const groups = useMemo(() => groupRowsByDay(state.rows), [state.rows]);
    const orderedRows = useMemo(() => groups.flatMap((g) => g.rows), [groups]);

    // Display order, so "first invalid" is the first one on screen
    const summary = useMemo(
        () => summarise(orderedRows, state.rateOverrides),
        [orderedRows, state.rateOverrides],
    );

    const filledCount = useMemo(
        () => state.rows.filter((r) => !isRowBlank(r)).length,
        [state.rows],
    );
    const isDirty = filledCount > 0;

    const foreignCurrencies = useMemo(
        () =>
            Array.from(
                new Set(
                    state.rows
                        .map((r) => r.currency)
                        .filter((c) => c && c !== "SGD"),
                ),
            ),
        [state.rows],
    );

    return {
        state,
        dispatch,
        summary,
        groups,
        orderedRows,
        filledCount,
        isDirty,
        foreignCurrencies,
    };
}
