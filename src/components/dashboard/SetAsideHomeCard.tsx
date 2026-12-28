/**
 * SetAsideHomeCard Component
 * The set-aside section on Home, from each person's payday until all their
 * items are done or the month ends. Renders nothing the rest of the time.
 */

import { AnimatePresence, m } from "motion/react";
import { useToday } from "../../hooks/useCurrentMonth";
import { useMemberPaydays } from "../../hooks/useMemberPaydays";
import { collapse } from "../../lib/motion";
import { openSetAside } from "../../lib/openSetAside";
import { getHomeSetAsideGroups } from "../../lib/setAside";
import type { HouseholdMember, MonthlyBudgetDetail } from "../../types/finance";
import { SetAsideSection } from "../budget/SetAsideSection";

export interface SetAsideHomeCardProps {
    budget: MonthlyBudgetDetail | null;
    members: readonly HouseholdMember[];
    /** Ids of `members`; keep the reference stable. */
    memberIds: readonly string[];
    /** Combined view: head each group with its owner. */
    byPerson: boolean;
    onOpenPath: (path: string) => void;
}

export function SetAsideHomeCard({
    budget,
    members,
    memberIds,
    byPerson,
    onOpenPath,
}: SetAsideHomeCardProps) {
    const today = useToday();
    const paydays = useMemberPaydays(memberIds);
    const groups = budget ? getHomeSetAsideGroups(budget, paydays, today) : [];

    return (
        <AnimatePresence initial={false}>
            {budget && groups.length > 0 && (
                <m.div key="set-aside" {...collapse}>
                    <div className="pt-5">
                        <SetAsideSection
                            // Switching view swaps the groups without animating
                            key={budget.budget.owner_id}
                            groups={groups}
                            members={members}
                            byPerson={byPerson}
                            onSelect={(item, ownerId) =>
                                openSetAside(
                                    item,
                                    ownerId,
                                    budget.budget.month,
                                    onOpenPath,
                                )
                            }
                        />
                    </div>
                </m.div>
            )}
        </AnimatePresence>
    );
}

export default SetAsideHomeCard;
