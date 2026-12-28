/**
 * PlanPage Component
 * Consolidated 5th navigation hub for Long-Term Financial Planning:
 * - Segmented sub-tabs: Goals | Recurring | Bonus | Loans
 * - Embeds GoalsPage, RecurringPage, the Bonus log, and a Loans placeholder
 * - The open tab comes from the URL (/plan/goals)
 * - Phones have no tabs: the page name and a back arrow to the Plan menu
 * - Eliminates scattered sidebar links while preserving route compatibility
 */

import { useLocation, useNavigate } from "react-router-dom";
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
import { PLAN_PAGES } from "../lib/sectionNav";
import { resolveSection, sectionPagePath } from "../lib/sectionPaths";

export interface PlanPageProps {
    className?: string;
}

export function PlanPage({ className = "" }: PlanPageProps) {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const isPhone = usePhoneLayout();
    const activePage =
        PLAN_PAGES.find((p) => p.id === resolveSection(pathname)?.page) ??
        PLAN_PAGES[0];
    const activeTab = activePage.id;

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            {/* Page Header */}
            <PageHeader
                title={isPhone ? activePage.label : "Plan"}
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
                        navigate(sectionPagePath("plan", id), {
                            replace: true,
                        });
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
