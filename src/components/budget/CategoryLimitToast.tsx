/**
 * CategoryLimitToast
 * Floating toast for category limit boundary crossings, plus a host that wires
 * it to useCategoryLimitToast. Mount the host once per page.
 */

import { AlertTriangle, Shield, Sparkles, X } from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { pop } from "../../lib/motion";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import {
    useCategoryLimitToast,
    type ToastAlert,
} from "../../hooks/useCategoryLimitToast";
import type { MonthlyBudgetCategoryDetail } from "../../types/finance";

export function CategoryLimitToastView({
    toast,
    onDismiss,
}: {
    toast: ToastAlert | null;
    onDismiss: () => void;
}) {
    const mask = useMoneyMask();
    return (
        <>
            {/* Immediate Toast Notification (Floating) */}
            <AnimatePresence>
                {toast && (
                    <m.div
                        key="limit-toast"
                        role="alert"
                        aria-live="assertive"
                        {...pop}
                        className="fixed top-[calc(1.25rem+env(safe-area-inset-top))] left-4 right-4 sm:left-auto sm:right-5 z-50 max-w-sm sm:max-w-md sm:w-full pointer-events-auto"
                    >
                        <div
                            className={`p-4 rounded-2xl border-2 border-(--border-ink) shadow-cute-lg flex items-start gap-3 backdrop-blur-md ${
                                toast.type === "covered"
                                    ? "bg-(--bg-cream) text-(--text-ink) dark:bg-(--bg-elevated) dark:text-(--text-ink)"
                                    : "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                            }`}
                        >
                            <div
                                className={`p-2 rounded-xl border border-(--border-ink) shadow-cute-sm shrink-0 ${
                                    toast.type === "covered"
                                        ? "bg-(--pastel-mint-light) text-emerald-900 dark:text-(--accent-mint-ink)"
                                        : "bg-(--pastel-butter) text-(--text-on-pastel)"
                                }`}
                            >
                                {toast.type === "covered" ? (
                                    <Shield
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                    />
                                ) : toast.type === "total-over" ? (
                                    <Sparkles
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                    />
                                ) : (
                                    <AlertTriangle
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                    />
                                )}
                            </div>
                            <div className="flex-1 min-w-0 pr-1">
                                <h4 className="text-xs font-black uppercase tracking-wider mb-0.5 font-display">
                                    {toast.title}
                                </h4>
                                <p className="text-xs font-bold leading-relaxed">
                                    {mask(toast.message)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={onDismiss}
                                aria-label="Dismiss notification"
                                className="relative p-1 rounded-lg after:absolute after:-inset-2.5 after:content-[''] hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-(--text-faint) hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </m.div>
                )}
            </AnimatePresence>
        </>
    );
}

export function CategoryLimitToastHost({
    categories,
}: {
    categories: MonthlyBudgetCategoryDetail[];
}) {
    const { toast, dismissToast } = useCategoryLimitToast(categories);
    return <CategoryLimitToastView toast={toast} onDismiss={dismissToast} />;
}
