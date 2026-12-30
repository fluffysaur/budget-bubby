/**
 * SpendPage Component
 * Consolidated navigation hub for Daily Spending & Monthly Budgets:
 * - Segmented sub-tabs: Expenses (Ledger, Filters & Trends) | Budget (Caps, Allocations & Waterfall)
 * - Embeds ExpensesPage and BudgetPage seamlessly
 * - Eliminates duplicate navigation between desktop and mobile viewports
 * - Synchronizes active sub-tab with URL (/spend/expenses | /spend/budget)
 * - One month picker for both tabs, on the title row (above the tabs on
 *   mobile). It docks into the header once it scrolls under it.
 * - The Sort alert shows on Expenses only while captures are waiting: under
 *   the header on phones, under the tabs on desktop so they never move
 * - Phones have no tabs: the page name and a back arrow to the Spend menu
 * - The open tab renders its actions into a slot beside the tabs
 */

import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { m } from "motion/react";
import { DURATION, EASE_OUT_SOFT } from "../lib/motion";
import { getCurrentMonth } from "../lib/dateUtils";
import { useFollowCurrentMonth } from "../hooks/useCurrentMonth";
import { usePhoneLayout } from "../hooks/usePhoneLayout";
import {
    setSpendMonthDockRegistration,
    useObserveSpendMonthPicker,
    useSpendMonthDockState,
} from "../hooks/useSpendMonthDock";
import { SortAlertCard } from "../components/inbox/SortAlertCard";
import { MonthPicker } from "../components/budget/MonthPicker";
import { PageHeader, SegmentedTabs } from "../components/ui";
import { ExpensesPage } from "./ExpensesPage";
import { BudgetPage } from "./BudgetPage";
import { feedback } from "../lib/delight/feedback";
import { SPEND_PAGES } from "../lib/sectionNav";
import {
    consumeSetAsideLink,
    parseExpensesLink,
    resolveSection,
    sectionPagePath,
    type ExpensesLink,
    type SpendSubTab,
} from "../lib/sectionPaths";

export interface SpendPageProps {
    onNavigateTab?: (tab: string) => void;
    className?: string;
}

export function SpendPage({ onNavigateTab, className = "" }: SpendPageProps) {
    const { pathname, search } = useLocation();
    const navigate = useNavigate();
    const isPhone = usePhoneLayout();

    // Derived directly from the URL to eliminate state-sync ping-pong
    const activeTab: SpendSubTab =
        resolveSection(pathname)?.page === "budget" ? "budget" : "expenses";

    // Shared month state synced between Expenses and Budget
    const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonth);
    useFollowCurrentMonth(selectedMonth, setSelectedMonth);

    // A link to one category (a done set-aside tile): show its month, hand the
    // category to Expenses, then drop the params so refresh starts clean
    const [expensesLink, setExpensesLink] = useState<ExpensesLink | null>(null);
    useEffect(() => {
        const link = parseExpensesLink(pathname, search);
        if (!link) return;
        setSelectedMonth(link.month);
        setExpensesLink(link);
        navigate(pathname, { replace: true });
    }, [pathname, search, navigate]);

    // A link to Set aside (the nudge): it is always about this month
    const [setAsideLink, setSetAsideLink] = useState<object | null>(null);
    useEffect(() => {
        const rest = consumeSetAsideLink(pathname, search);
        if (rest === null) return;
        setSelectedMonth(getCurrentMonth());
        setSetAsideLink({});
        navigate(`${pathname}${rest}`, { replace: true });
    }, [pathname, search, navigate]);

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

    // Inline picker: observed so it can dock into the header once scrolled away
    const monthPickerRef = useRef<HTMLDivElement>(null);
    useObserveSpendMonthPicker(monthPickerRef, true);
    const { docked } = useSpendMonthDockState();

    // Slot beside the tabs where the open tab renders its actions
    const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);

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

    // Both tabs share one scroll position. The page can measure short while
    // they swap, which would jump to the top, so put it back before paint.
    const keepScrollRef = useRef<number | null>(null);
    useLayoutEffect(() => {
        const main = document.querySelector("main");
        const top = keepScrollRef.current;
        keepScrollRef.current = null;
        if (!main || top === null) return;
        main.scrollTop = top;
        // Again once a tab opened for the first time has its content
        const frame = requestAnimationFrame(() => {
            main.scrollTop = top;
        });
        return () => cancelAnimationFrame(frame);
    }, [activeTab]);

    const handleTabChange = useCallback(
        (tabId: string) => {
            const nextTab = tabId as SpendSubTab;
            if (nextTab !== activeTab) {
                keepScrollRef.current =
                    document.querySelector("main")?.scrollTop ?? null;
                feedback.routine("tab");
            }
            navigate(sectionPagePath("spend", nextTab), { replace: true });
        },
        [activeTab, navigate],
    );

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            {/* Page Header: title + shared month picker (stacked on mobile) */}
            <div>
                <PageHeader
                    title={
                        isPhone
                            ? SPEND_PAGES.find((p) => p.id === activeTab)?.label
                            : "Spend"
                    }
                    onBack={
                        isPhone
                            ? () => navigate("/spend", { replace: true })
                            : undefined
                    }
                    backLabel="Back to Spend"
                    actions={
                        <div
                            ref={monthPickerRef}
                            data-testid="spend-month-picker"
                            inert={docked}
                            className={`w-full sm:w-auto transition-opacity duration-150 motion-reduce:transition-none ${
                                docked ? "opacity-0" : "opacity-100"
                            }`}
                        >
                            <MonthPicker
                                selectedMonth={selectedMonth}
                                onChangeMonth={setSelectedMonth}
                            />
                        </div>
                    }
                />
                {isPhone && activeTab === "expenses" && <SortAlertCard />}
            </div>

            {/* Sub-tabs, with the open tab's actions beside them (below on mobile) */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                {!isPhone && (
                    <SegmentedTabs
                        tabs={SPEND_PAGES.map((tab) => {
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
                )}
                <div
                    ref={setActionsSlot}
                    data-testid="spend-tab-actions"
                    className="flex items-center gap-2 empty:hidden max-sm:*:flex-1 sm:justify-end"
                />
            </div>

            {/* Embedded Sub-Tab Content: mounted once visited, animated cleanly on switch */}
            <div className="pt-1">
                {(visitedTabs.expenses || activeTab === "expenses") && (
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
                        {!isPhone && <SortAlertCard className="pb-4" />}
                        <ExpensesPage
                            embedded={true}
                            selectedMonth={selectedMonth}
                            onChangeMonth={setSelectedMonth}
                            isActive={activeTab === "expenses"}
                            link={expensesLink}
                            actionsSlot={actionsSlot}
                        />
                    </m.div>
                )}
                {(visitedTabs.budget || activeTab === "budget") && (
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
                            setAsideLink={setAsideLink}
                            actionsSlot={actionsSlot}
                        />
                    </m.div>
                )}
            </div>
        </div>
    );
}

export default SpendPage;
