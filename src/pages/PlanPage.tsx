/**
 * PlanPage Component
 * Consolidated 5th navigation hub for Long-Term Financial Planning:
 * - Segmented sub-tabs: Goals | Recurring | Bonus | Loans
 * - Embeds GoalsPage, RecurringPage, the Bonus log, and a Loans placeholder
 * - Phones have no tabs: the page name and a back arrow to the Plan menu
 * - Eliminates scattered sidebar links while preserving route compatibility
 */

import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { m } from "motion/react";
import { getFadeRise } from "../lib/motion";
import { usePhoneLayout } from "../hooks/usePhoneLayout";
import { PageHeader, SegmentedTabs } from "../components/ui";
import { GoalsPage } from "./GoalsPage";
import { RecurringPage } from "./RecurringPage";
import { PiggyBankPage } from "./PiggyBankPage";
import { BonusLogPanel } from "../components/bonus/BonusLogPanel";
import { LoansPlaceholder } from "../components/loans/LoansPlaceholder";
import { feedback } from "../lib/delight/feedback";
import { PLAN_PAGES, type PlanSubTab } from "../lib/sectionNav";

export interface PlanPageProps {
    initialTab?: PlanSubTab;
    onNavigateTab?: (tab: string) => void;
    className?: string;
}

export function PlanPage({
    initialTab = "goals",
    className = "",
}: PlanPageProps) {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const isPhone = usePhoneLayout();
    const tabParam = searchParams.get("tab") as PlanSubTab | null;
    const goalIdParam = searchParams.get("goalId");
    const validTab =
        tabParam && PLAN_PAGES.some((t) => t.id === tabParam) ? tabParam : null;

    const [activeTab, setActiveTab] = useState<PlanSubTab>(
        goalIdParam ? "goals" : validTab || initialTab,
    );

    useEffect(() => {
        if (goalIdParam) {
            setActiveTab("goals");
        } else if (validTab) {
            setActiveTab(validTab);
        } else if (initialTab) {
            setActiveTab(initialTab);
        }
    }, [goalIdParam, validTab, initialTab]);

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            {/* Page Header */}
            <PageHeader
                title={
                    isPhone
                        ? PLAN_PAGES.find((p) => p.id === activeTab)?.label
                        : "Plan"
                }
                onBack={
                    isPhone
                        ? () => navigate("/plan", { replace: true })
                        : undefined
                }
                backLabel="Back to Plan"
            />

            {/* Segmented Sub-Tab Bar */}
            {!isPhone && (
                <SegmentedTabs
                    tabs={PLAN_PAGES.map((tab) => {
                        const Icon = tab.icon;
                        return {
                            id: tab.id,
                            label: tab.label,
                            icon: <Icon className="h-4 w-4" />,
                        };
                    })}
                    activeTab={activeTab}
                    onChange={(id) => {
                        if (id !== activeTab) {
                            feedback.routine("tab");
                        }
                        setActiveTab(id);
                    }}
                />
            )}

            {/* Embedded Sub-Tab Content with fadeRise animation */}
            <m.div key={activeTab} {...getFadeRise()} className="pt-1">
                {activeTab === "goals" && <GoalsPage embedded={true} />}
                {activeTab === "piggy" && <PiggyBankPage embedded={true} />}
                {activeTab === "recurring" && <RecurringPage embedded={true} />}
                {activeTab === "bonus" && <BonusLogPanel />}
                {activeTab === "loans" && <LoansPlaceholder />}
            </m.div>
        </div>
    );
}

export default PlanPage;
