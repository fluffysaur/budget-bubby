/**
 * SpendPage Component
 * Consolidated navigation hub for Daily Spending & Monthly Budgets:
 * - Segmented sub-tabs: Expenses (Ledger, Filters & Trends) | Budget (Caps, Allocations & Waterfall)
 * - Embeds ExpensesPage and BudgetPage seamlessly
 * - Eliminates duplicate navigation between desktop and mobile viewports
 * - Synchronizes active sub-tab with URL (?tab=expenses | ?tab=budget)
 */

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Receipt, PieChart } from "lucide-react";
import { m } from "motion/react";
import { DURATION, EASE_OUT_SOFT } from "../lib/motion";
import { getCurrentMonth } from "../lib/dateUtils";
import { useFollowCurrentMonth } from "../hooks/useCurrentMonth";
import { setSpendMonthDockRegistration } from "../hooks/useSpendMonthDock";
import { PageHeader, SegmentedTabs } from "../components/ui";
import { ExpensesPage } from "./ExpensesPage";
import { BudgetPage } from "./BudgetPage";
import { feedback } from "../lib/delight/feedback";

export type SpendSubTab = "expenses" | "budget";

export interface SpendPageProps {
    initialTab?: SpendSubTab;
    onNavigateTab?: (tab: string) => void;
    className?: string;
}

const SUB_TABS: { id: SpendSubTab; label: string; icon: typeof Receipt }[] = [
    { id: "expenses", label: "Expenses", icon: Receipt },
    { id: "budget", label: "Budget", icon: PieChart },
];

export function SpendPage({
    initialTab = "expenses",
    onNavigateTab,
    className = "",
}: SpendPageProps) {
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get("tab") as SpendSubTab | null;
    const validTab =
        tabParam === "expenses" || tabParam === "budget" ? tabParam : null;

    // Derived directly from URL searchParams to eliminate state-sync ping-pong
    const activeTab: SpendSubTab = validTab ?? initialTab;

    // Shared month state synced between Expenses and Budget
    const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonth);
    useFollowCurrentMonth(selectedMonth, setSelectedMonth);

    // Keep visited sub-tabs mounted so switching Expenses <-> Budget is instant and preserves scroll/filter state
    const [visitedTabs, setVisitedTabs] = useState<{
        expenses: boolean;
        budget: boolean;
    }>(() => ({
        expenses: activeTab === "expenses",
        budget: activeTab === "budget",
    }));

    useEffect(() => {
        setVisitedTabs((prev) => {
            if (prev[activeTab]) return prev;
            return { ...prev, [activeTab]: true };
        });
    }, [activeTab]);

    // Register shared month controls for AppHeader sticky-docking
    useEffect(() => {
        setSpendMonthDockRegistration({
            active: true,
            selectedMonth,
            onChangeMonth: setSelectedMonth,
        });
    }, [selectedMonth]);

    useEffect(() => {
        return () => {
            setSpendMonthDockRegistration({
                active: false,
                docked: false,
                onChangeMonth: null,
            });
        };
    }, []);

    const handleTabChange = useCallback(
        (tabId: string) => {
            const nextTab = tabId as SpendSubTab;
            if (nextTab !== activeTab) {
                feedback.routine("tab");
            }
            setSearchParams({ tab: nextTab }, { replace: true });
        },
        [activeTab, setSearchParams],
    );

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            {/* Page Header */}
            <PageHeader title="Spend" />

            {/* Segmented Sub-Tab Bar */}
            <SegmentedTabs
                tabs={SUB_TABS.map((tab) => {
                    const Icon = tab.icon;
                    return {
                        id: tab.id,
                        label: tab.label,
                        icon: <Icon className="h-4 w-4" />,
                    };
                })}
                activeTab={activeTab}
                accent="butter"
                onChange={handleTabChange}
            />

            {/* Embedded Sub-Tab Content: mounted once visited, animated cleanly on switch */}
            <div className="pt-1">
                {visitedTabs.expenses && (
                    <m.div
                        initial={false}
                        animate={{ opacity: activeTab === "expenses" ? 1 : 0 }}
                        transition={{
                            duration: DURATION.enter,
                            ease: EASE_OUT_SOFT,
                        }}
                        className={
                            activeTab === "expenses" ? "block" : "hidden"
                        }
                        aria-hidden={activeTab !== "expenses"}
                    >
                        <ExpensesPage
                            embedded={true}
                            selectedMonth={selectedMonth}
                            onChangeMonth={setSelectedMonth}
                            isActive={activeTab === "expenses"}
                        />
                    </m.div>
                )}
                {visitedTabs.budget && (
                    <m.div
                        initial={false}
                        animate={{ opacity: activeTab === "budget" ? 1 : 0 }}
                        transition={{
                            duration: DURATION.enter,
                            ease: EASE_OUT_SOFT,
                        }}
                        className={activeTab === "budget" ? "block" : "hidden"}
                        aria-hidden={activeTab !== "budget"}
                    >
                        <BudgetPage
                            embedded={true}
                            onNavigateTab={onNavigateTab}
                            selectedMonth={selectedMonth}
                            onChangeMonth={setSelectedMonth}
                            isActive={activeTab === "budget"}
                        />
                    </m.div>
                )}
            </div>
        </div>
    );
}

export default SpendPage;
