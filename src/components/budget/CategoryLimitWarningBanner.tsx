/**
 * CategoryLimitWarningBanner Component
 * Persistent alert banner displayed on BudgetPage when any spendable
 * category spending is nearing or over its monthly cap (Home shows these in
 * its alerts carousel instead):
 * - Nearing limit (>= 80% and < 100%): Amber warning alert
 * - Over limit (>= 100%, covered by Buffer): Calm neutral slate alert
 * - Over limit (>= 100%, uncovered / total over): Calm soft-amber alert
 *
 * The 'expenseAdded' toast and warning sound come from useCategoryLimitToast,
 * which this banner mounts for Budget (Home mounts CategoryLimitToastHost).
 */

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
    AlertCircle,
    AlertTriangle,
    X,
    ArrowUpRight,
    Shield,
} from "lucide-react";
import { computeCategoryLimitAlerts } from "../../lib/categoryLimitAlerts";
import type { MonthlyBudgetCategoryDetail } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { m, AnimatePresence } from "motion/react";
import { CategoryLimitToastView } from "./CategoryLimitToast";
import { useCategoryLimitToast } from "../../hooks/useCategoryLimitToast";
import { collapse } from "../../lib/motion";

export interface CategoryLimitWarningBannerProps {
    categories?: MonthlyBudgetCategoryDetail[];
    className?: string;
    onNavigateCategory?: (categoryId: string) => void;
}

type CategoryLimitAlertType = "exceeded" | "covered" | "warning";

const DISMISSED_ALERTS_KEY = "bb_dismissed_category_limit_alerts_v1";
const DISMISSED_ALERTS_EVENT = "categoryLimitAlertsDismissed";

function readDismissedAlerts(): Record<CategoryLimitAlertType, boolean> {
    try {
        const raw = window.sessionStorage.getItem(DISMISSED_ALERTS_KEY);
        if (!raw) return { exceeded: false, covered: false, warning: false };
        const parsed = JSON.parse(raw) as Partial<
            Record<CategoryLimitAlertType, unknown>
        >;
        return {
            exceeded: Boolean(parsed.exceeded),
            covered: Boolean(parsed.covered),
            warning: Boolean(parsed.warning),
        };
    } catch {
        return { exceeded: false, covered: false, warning: false };
    }
}

function persistDismissedAlerts(
    next: Record<CategoryLimitAlertType, boolean>,
): void {
    try {
        window.sessionStorage.setItem(
            DISMISSED_ALERTS_KEY,
            JSON.stringify(next),
        );
    } catch {
        // ignore storage errors
    }
}

export const CategoryLimitWarningBanner = React.memo(
    function CategoryLimitWarningBanner({
        categories = [],
        className = "",
        onNavigateCategory,
    }: CategoryLimitWarningBannerProps) {
        const { toast, dismissToast, prefs } =
            useCategoryLimitToast(categories);
        const [dismissedTypes, setDismissedTypes] = useState<
            Record<CategoryLimitAlertType, boolean>
        >(() => readDismissedAlerts());
        // Derived persistent banner alerts
        const { exceededAlerts, coveredAlerts, warningAlerts } = useMemo(
            () =>
                computeCategoryLimitAlerts(
                    categories,
                    prefs.budget_warning_pct,
                ),
            [categories, prefs.budget_warning_pct],
        );

        useEffect(() => {
            const handleSyncDismissed = () => {
                setDismissedTypes(readDismissedAlerts());
            };
            window.addEventListener(
                DISMISSED_ALERTS_EVENT,
                handleSyncDismissed,
            );
            return () =>
                window.removeEventListener(
                    DISMISSED_ALERTS_EVENT,
                    handleSyncDismissed,
                );
        }, []);

        const handleDismissAlert = useCallback(
            (type: CategoryLimitAlertType) => {
                setDismissedTypes((prev) => {
                    if (prev[type]) return prev;
                    const next = { ...prev, [type]: true };
                    persistDismissedAlerts(next);
                    window.dispatchEvent(
                        new CustomEvent(DISMISSED_ALERTS_EVENT),
                    );
                    return next;
                });
            },
            [],
        );

        const visibleExceededAlerts = useMemo(
            () => (dismissedTypes.exceeded ? [] : exceededAlerts),
            [dismissedTypes.exceeded, exceededAlerts],
        );

        const visibleCoveredAlerts = useMemo(
            () => (dismissedTypes.covered ? [] : coveredAlerts),
            [dismissedTypes.covered, coveredAlerts],
        );

        const visibleWarningAlerts = useMemo(
            () => (dismissedTypes.warning ? [] : warningAlerts),
            [dismissedTypes.warning, warningAlerts],
        );

        const hasAnyAlerts =
            visibleExceededAlerts.length > 0 ||
            visibleCoveredAlerts.length > 0 ||
            visibleWarningAlerts.length > 0;

        return (
            <>
                <CategoryLimitToastView
                    toast={toast}
                    onDismiss={dismissToast}
                />

                {/* Persistent Warning Banner (In-Flow) */}
                <AnimatePresence>
                    {hasAnyAlerts && (
                        <m.div
                            key="category-limit-banner"
                            {...collapse}
                            className={`space-y-2.5 ${className}`}
                        >
                            <div
                                data-testid="category-limit-warning-banner"
                                role="region"
                                aria-label="Category Budget Guardrails"
                                className="space-y-2.5"
                            >
                                {/* Over Cap Alert (Coral tone for distinctness from Near) */}
                                {visibleExceededAlerts.length > 0 && (
                                    <div
                                        data-testid="category-limit-exceeded-banner"
                                        className="p-4 rounded-2xl border-2 border-(--border-ink) bg-(--accent-coral-subtle) dark:bg-rose-950/40 text-(--accent-coral-ink) dark:text-rose-300 shadow-cute-sm transition-colors"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className="p-1.5 rounded-xl bg-(--accent-coral) text-(--text-on-accent) border border-(--border-ink) shrink-0 mt-0.5">
                                                <AlertCircle
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                                    <span className="text-xs font-black uppercase tracking-wider text-(--accent-coral-ink) dark:text-rose-300 font-display">
                                                        Over Cap (
                                                        {
                                                            visibleExceededAlerts.length
                                                        }
                                                        )
                                                    </span>
                                                </div>
                                                <div className="space-y-1">
                                                    {visibleExceededAlerts.map(
                                                        (item) => (
                                                            <div
                                                                key={item.id}
                                                                className="flex items-center justify-between gap-2 text-xs font-bold text-(--accent-coral-ink) dark:text-rose-300 flex-wrap"
                                                            >
                                                                <span>
                                                                    {item.name}{" "}
                                                                    is{" "}
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.over
                                                                        }
                                                                    />{" "}
                                                                    over
                                                                </span>
                                                                <span className="text-[11px] font-mono-num opacity-90">
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.spent
                                                                        }
                                                                    />{" "}
                                                                    of{" "}
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.allocated
                                                                        }
                                                                    />{" "}
                                                                    (
                                                                    {
                                                                        item.percentage
                                                                    }
                                                                    %)
                                                                </span>
                                                            </div>
                                                        ),
                                                    )}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDismissAlert(
                                                        "exceeded",
                                                    )
                                                }
                                                aria-label="Dismiss Over Cap alert"
                                                className="shrink-0 -mr-2 -mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-inherit opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                            >
                                                <X
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Covered by Buffer Alert (Neutral Slate) */}
                                {visibleCoveredAlerts.length > 0 && (
                                    <div
                                        data-testid="category-limit-covered-banner"
                                        className="p-4 rounded-2xl border-2 border-(--border-ink) bg-(--bg-cream) dark:bg-(--bg-elevated) text-(--text-ink) shadow-cute-sm transition-colors"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className="p-1.5 rounded-xl bg-(--pastel-mint-light) text-emerald-900 dark:text-(--accent-mint-ink) border border-(--border-ink) shrink-0 mt-0.5">
                                                <Shield
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                                    <span className="text-xs font-black uppercase tracking-wider text-(--text-ink) font-display">
                                                        Covered by Buffer (
                                                        {
                                                            visibleCoveredAlerts.length
                                                        }
                                                        )
                                                    </span>
                                                </div>
                                                <div className="space-y-1">
                                                    {visibleCoveredAlerts.map(
                                                        (item) => (
                                                            <div
                                                                key={item.id}
                                                                className="flex items-center justify-between gap-2 text-xs font-bold text-(--text-ink) flex-wrap"
                                                            >
                                                                <span>
                                                                    {item.name}{" "}
                                                                    is{" "}
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.over
                                                                        }
                                                                    />{" "}
                                                                    over —
                                                                    covered by
                                                                    Buffer
                                                                </span>
                                                                <span className="text-[11px] font-mono-num opacity-80">
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.spent
                                                                        }
                                                                    />{" "}
                                                                    of{" "}
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.allocated
                                                                        }
                                                                    />{" "}
                                                                    (
                                                                    {
                                                                        item.percentage
                                                                    }
                                                                    %)
                                                                </span>
                                                            </div>
                                                        ),
                                                    )}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDismissAlert(
                                                        "covered",
                                                    )
                                                }
                                                aria-label="Dismiss Covered by Buffer alert"
                                                className="shrink-0 -mr-2 -mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-inherit opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                            >
                                                <X
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Nearing Cap Warning (Amber) */}
                                {visibleWarningAlerts.length > 0 && (
                                    <div
                                        data-testid="category-limit-nearing-banner"
                                        className="p-4 rounded-2xl border-2 border-(--border-ink) bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 shadow-cute-sm transition-colors"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className="p-1.5 rounded-xl bg-(--pastel-butter) text-(--text-on-pastel) border border-(--border-ink) shrink-0 mt-0.5">
                                                <AlertTriangle
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                                    <span className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-200 font-display">
                                                        Near Limit (
                                                        {
                                                            visibleWarningAlerts.length
                                                        }
                                                        )
                                                    </span>
                                                </div>
                                                <div className="space-y-1">
                                                    {visibleWarningAlerts.map(
                                                        (item) => (
                                                            <div
                                                                key={item.id}
                                                                className="flex items-center justify-between gap-2 text-xs font-bold text-amber-800 dark:text-amber-200 flex-wrap"
                                                            >
                                                                <span>
                                                                    {item.name}{" "}
                                                                    is at{" "}
                                                                    {
                                                                        item.percentage
                                                                    }
                                                                    % (
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.spent
                                                                        }
                                                                    />{" "}
                                                                    of{" "}
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.allocated
                                                                        }
                                                                    />
                                                                    ) —{" "}
                                                                    <CurrencyText
                                                                        amount={
                                                                            item.left
                                                                        }
                                                                    />{" "}
                                                                    left
                                                                </span>
                                                                {onNavigateCategory && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            onNavigateCategory(
                                                                                item.id,
                                                                            )
                                                                        }
                                                                        className="inline-flex items-center gap-1 text-[11px] font-black text-amber-800 dark:text-amber-200 hover:underline cursor-pointer"
                                                                    >
                                                                        <span>
                                                                            View
                                                                        </span>
                                                                        <ArrowUpRight
                                                                            className="h-3 w-3"
                                                                            strokeWidth={
                                                                                2.5
                                                                            }
                                                                        />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        ),
                                                    )}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDismissAlert(
                                                        "warning",
                                                    )
                                                }
                                                aria-label="Dismiss Near Limit alert"
                                                className="shrink-0 -mr-2 -mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-inherit opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                            >
                                                <X
                                                    className="h-4 w-4"
                                                    strokeWidth={2.5}
                                                />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </m.div>
                    )}
                </AnimatePresence>
            </>
        );
    },
);
CategoryLimitWarningBanner.displayName = "CategoryLimitWarningBanner";

export default CategoryLimitWarningBanner;
