/**
 * useCategoryLimitToast
 * Listens to the window 'expenseAdded' event and, when a newly logged expense
 * pushes a spendable category across its warning threshold or 100% cap, plays
 * the warning sound/haptic and shows a transient toast (auto-dismissed after
 * 5 seconds). Honours the member's notification preferences (shared
 * read-only query, see useNotificationPrefsRead).
 *
 * Mount once per page: every instance reacts to the same window event.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { formatSGD } from "../lib/currency";
import {
    isBufferCategory,
    isSpendableCategory,
} from "../lib/financialFormulas";
import { evaluateSpendablePostLog } from "../lib/honestLog";
import { playBudgetWarningSound } from "../lib/soundEffects";
import { haptics } from "../lib/haptics";
import { useLoggedInMember } from "./useLoggedInMember";
import { useNotificationPrefsRead } from "./useNotificationPrefsRead";
import type { Expense, MonthlyBudgetCategoryDetail } from "../types/finance";

export interface ToastAlert {
    id: string;
    type: "warning" | "covered" | "total-over";
    title: string;
    message: string;
}

export function useCategoryLimitToast(
    categories: MonthlyBudgetCategoryDetail[],
) {
    const { me } = useLoggedInMember();
    const activeMemberId = me?.id ?? "";

    const [toast, setToast] = useState<ToastAlert | null>(null);
    const { prefs } = useNotificationPrefsRead(activeMemberId);
    const categoriesRef = useRef(categories);
    const prefsRef = useRef(prefs);

    useEffect(() => {
        categoriesRef.current = categories;
    }, [categories]);

    useEffect(() => {
        prefsRef.current = prefs;
    }, [prefs]);

    // Listen to window 'expenseAdded' event to detect boundary crossing
    useEffect(() => {
        const handleExpenseAdded = (e: Event) => {
            const customEvent = e as CustomEvent<Expense>;
            const expense = customEvent.detail;
            if (!expense) return;

            const currentCats = categoriesRef.current;
            const currentPrefs = prefsRef.current;
            const targetCat = currentCats.find(
                (c) =>
                    c.category_id === expense.category_id ||
                    c.category?.id === expense.category_id,
            );

            if (
                !targetCat ||
                !isSpendableCategory(
                    targetCat.category || targetCat.category_id,
                )
            ) {
                return;
            }

            const allocated = targetCat.allocated_amount || 0;
            if (allocated <= 0) return;

            const prevSpent = targetCat.actualSpent || 0;
            const addedAmount = Number(expense.amount) || 0;
            const newSpent = prevSpent + addedAmount;

            const prevPct = (prevSpent / allocated) * 100;
            const newPct = (newSpent / allocated) * 100;
            const catName = targetCat.category?.name || "Category";
            const warningThreshold = currentPrefs.budget_warning_pct || 80;

            if (newPct >= 100 && prevPct < 100) {
                if (currentPrefs.budget_limit_alerts) {
                    const overAmount = Math.max(0, newSpent - allocated);
                    const evalResult = evaluateSpendablePostLog(
                        currentCats,
                        expense,
                    );
                    const isBuffer = isBufferCategory(
                        targetCat.category || targetCat.category_id,
                    );

                    if (
                        !isBuffer &&
                        evalResult.projectedCategoryStatus === "covered"
                    ) {
                        setToast({
                            id: String(Date.now()),
                            type: "covered",
                            title: "Logged!",
                            message: `${catName} is ${formatSGD(overAmount)} over — covered by Buffer`,
                        });
                    } else if (evalResult.isTotalOver) {
                        setToast({
                            id: String(Date.now()),
                            type: "total-over",
                            title: "Honest log",
                            message: `${formatSGD(evalResult.totalOverAmount)} over cap`,
                        });
                    } else {
                        setToast({
                            id: String(Date.now()),
                            type: "covered",
                            title: "Logged!",
                            message: `${catName} is ${formatSGD(overAmount)} over cap`,
                        });
                    }
                }
            } else if (
                newPct >= warningThreshold &&
                prevPct < warningThreshold
            ) {
                try {
                    playBudgetWarningSound();
                    haptics.warning();
                } catch (err) {
                    console.debug(
                        "Error triggering warning sound/haptic:",
                        err,
                    );
                }
                if (currentPrefs.budget_limit_alerts) {
                    const leftAmount = Math.max(0, allocated - newSpent);
                    setToast({
                        id: String(Date.now()),
                        type: "warning",
                        title: `${catName} at ${Math.round(newPct)}%`,
                        message: `${formatSGD(leftAmount)} left`,
                    });
                }
            }
        };

        window.addEventListener("expenseAdded", handleExpenseAdded);
        return () =>
            window.removeEventListener("expenseAdded", handleExpenseAdded);
    }, []);

    // Auto-dismiss toast after 5 seconds
    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => {
            setToast(null);
        }, 5000);
        return () => clearTimeout(timer);
    }, [toast]);

    const dismissToast = useCallback(() => setToast(null), []);

    return { toast, dismissToast, prefs };
}
