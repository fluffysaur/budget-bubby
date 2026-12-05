/**
 * Spend MonthPicker scroll handoff: when the inline MonthPicker on Spend
 * (Expenses or Budget) scrolls under the sticky header, it docks into the
 * header on desktop and fuses cleanly beneath the header on mobile.
 *
 * Uses a tiny external store (same pattern as useHomeBubbyDock) so scroll
 * transitions only re-render the header dock and inline picker slot.
 */

import { useEffect, useSyncExternalStore, type RefObject } from "react";

export const SPEND_MONTH_LAYOUT_ID = "spend-month-picker";

export interface SpendMonthDockState {
    active: boolean;
    docked: boolean;
    selectedMonth: string;
    onChangeMonth: ((month: string) => void) | null;
}

let state: SpendMonthDockState = {
    active: false,
    docked: false,
    selectedMonth: "",
    onChangeMonth: null,
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function setSpendMonthDockRegistration(
    next: Partial<SpendMonthDockState>,
): void {
    const merged: SpendMonthDockState = { ...state, ...next };
    if (
        merged.active === state.active &&
        merged.docked === state.docked &&
        merged.selectedMonth === state.selectedMonth &&
        merged.onChangeMonth === state.onChangeMonth
    ) {
        return;
    }
    state = merged;
    emit();
}

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
};

const getSnapshot = () => state;
const SERVER_SNAPSHOT: SpendMonthDockState = {
    active: false,
    docked: false,
    selectedMonth: "",
    onChangeMonth: null,
};
const getServerSnapshot = () => SERVER_SNAPSHOT;

/** Subscribe to Spend MonthPicker dock state. */
export function useSpendMonthDockState(): SpendMonthDockState {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * Observe the active inline MonthPicker element against the area below the
 * sticky header. When it scrolls above the header edge, dock into AppHeader.
 */
export function useObserveSpendMonthPicker(
    ref: RefObject<Element | null>,
    enabled: boolean,
): void {
    useEffect(() => {
        if (!enabled) return;
        const el = ref.current;
        if (!el || typeof IntersectionObserver === "undefined") {
            setSpendMonthDockRegistration({ docked: false });
            return;
        }
        const header = document.querySelector("header");
        const top = Math.round(
            header?.getBoundingClientRect().height ||
                (window.innerWidth >= 640 ? 64 : 56),
        );
        const io = new IntersectionObserver(
            (entries) => {
                const last = entries[entries.length - 1];
                if (!last) return;
                // Only dock when the element scrolled ABOVE the header edge, not when below the viewport
                const scrolledAbove =
                    !last.isIntersecting && last.boundingClientRect.top < top;
                setSpendMonthDockRegistration({ docked: scrolledAbove });
            },
            { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0.2 },
        );
        io.observe(el);
        return () => {
            io.disconnect();
            setSpendMonthDockRegistration({ docked: false });
        };
    }, [ref, enabled]);
}
