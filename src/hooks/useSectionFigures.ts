/**
 * The one figure each section-menu row shows. Every figure matches one on the
 * page it opens, for the active perspective and this month.
 * Nothing to show (failed, offline, or nothing added yet) is `none`: the row
 * still opens its page.
 * A row also gets a status pill, only when something needs the user.
 */

import { useMemo } from "react";
import { useHousehold } from "../context/HouseholdContext";
import type { BadgeVariant } from "../components/ui/Badge";
import { formatBadgeCount } from "./useInboxBadge";
import { calculateFilteredNetWorth } from "../lib/accountTypeFilter";
import { summarizeBonusesYtd } from "../lib/bonusFormulas";
import { openCards } from "../lib/closing";
import {
    getUnpaidCardCycles,
    sumUnpaidCardBills,
} from "../lib/creditCardCycles";
import { getTodayDateString } from "../lib/dateUtils";
import { isExpenseVisibleForPerspective } from "../lib/expenseFilter";
import {
    calculateCardDebt,
    filterStatementsForPerspective,
    getMemberSpendShare,
} from "../lib/financialFormulas";
import { goalVisibleToMember } from "../lib/goalShares";
import {
    buildAirlineOverview,
    filterPoolsForPerspective,
    formatMilesCount,
    getSoonestExpiry,
} from "../lib/milesMath";
import { AIRLINE_PROGRAMS } from "../lib/milesPresets";
import {
    filterPiggiesForPerspective,
    piggyProgress,
    piggyTotal,
} from "../lib/piggyBank";
import {
    getRecurringItemStatus,
    getRecurringMonthlyShare,
    isDeductionType,
} from "../lib/recurringItems";
import { withoutPlannedPayments } from "../lib/recurringLinks";
import { baselineMonths } from "../lib/roadmap";
import type {
    AccountsSubTab,
    PlanSubTab,
    SpendSubTab,
} from "../lib/sectionPaths";
import type { CreditCard, CreditCardStatement } from "../types/finance";
import { useAccountsQuery } from "./finance/accounts";
import {
    useBudgetDetailQuery,
    useBudgetHistoryQuery,
    useRecurringItemsQuery,
} from "./finance/budget";
import {
    useCreditCardsQuery,
    useCreditCardStatementsQuery,
} from "./finance/cards";
import { useCategoriesQuery } from "./finance/categories";
import { useExpensesQuery } from "./finance/expenses";
import { useGoalsQuery } from "./finance/goals";
import { useSortSummary } from "./finance/sharedHalves";
import { useMilesPoolsQuery } from "./finance/miles";
import { usePiggyBanksQuery } from "./finance/piggy";
import { useBonusEventsQuery } from "./finance/settleUps";
import { useCurrentMonth } from "./useCurrentMonth";
import type { GoalsFundedState } from "./useGoalsFunded";
import type { RoadmapState } from "./useRoadmap";

export type SectionFigure =
    | { status: "loading" }
    | { status: "none" }
    /** `label` says what the number is, for screen readers. */
    | {
          status: "ready";
          amount: number;
          label: string;
          /** A budget or limit: shown without cents. */
          isEstimate?: boolean;
      }
    | { status: "ready"; text: string; label: string };

/** `shortfall` is money, so the menu renders it (and can mask it). */
export type SectionPill =
    | { variant: BadgeVariant; text: string }
    | { variant: BadgeVariant; shortfall: number };

export type SectionPills<T extends string> = Partial<Record<T, SectionPill>>;

/** Card bills this close to their due date are worth a pill. */
const DUE_SOON_DAYS = 7;

const LOADING: SectionFigure = { status: "loading" };
const NONE: SectionFigure = { status: "none" };
const AIRLINE_CODES = AIRLINE_PROGRAMS.map((a) => a.code);

interface QueryState {
    data: unknown;
    isLoading: boolean;
    isPlaceholderData: boolean;
}

/** Null once every query has its own data; otherwise what to show instead. */
function pending(...queries: QueryState[]): SectionFigure | null {
    // Placeholder data belongs to another person or month
    if (queries.some((q) => q.isLoading || q.isPlaceholderData)) return LOADING;
    if (queries.some((q) => q.data === undefined)) return NONE;
    return null;
}

function sum(values: number[]): number {
    return Math.round(values.reduce((acc, v) => acc + v, 0) * 100) / 100;
}

/** Every logged unpaid bill, as on Credit Cards. */
function unpaidOnCards(
    cards: CreditCard[],
    statements: CreditCardStatement[],
    today: string,
): number {
    return sumUnpaidCardBills(cards, statements, today);
}

/** What's left to spend this month, for the bar above the Spend menu. */
export type SpendLeft =
    | { status: "loading" }
    | { status: "none" }
    | {
          status: "ready";
          month: string;
          left: number;
          spent: number;
          allocated: number;
      };

export function useSpendFigures(): {
    left: SpendLeft;
    figures: Record<SpendSubTab, SectionFigure>;
    pills: SectionPills<SpendSubTab>;
} {
    const { perspective, activeMember, members } = useHousehold();
    const month = useCurrentMonth();
    const memberIds = useMemo(() => members.map((m) => m.id), [members]);
    const expensesFilter = useMemo(() => ({ month }), [month]);
    const expenses = useExpensesQuery(expensesFilter);
    const categories = useCategoriesQuery();
    const recurring = useRecurringItemsQuery();
    const inbox = useSortSummary();
    const hasMembers = memberIds.length > 0;
    const budget = useBudgetDetailQuery(
        month,
        perspective,
        activeMember?.id,
        memberIds,
        { enabled: hasMembers },
    );

    const spent = sum(
        withoutPlannedPayments(expenses.data ?? [], recurring.data)
            .filter((e) =>
                isExpenseVisibleForPerspective(
                    e,
                    perspective,
                    activeMember?.id,
                ),
            )
            .map((e) =>
                getMemberSpendShare(
                    e,
                    categories.data ?? [],
                    activeMember?.id,
                    perspective,
                ),
            ),
    );
    const detail = budget.data;
    const budgetPending = hasMembers ? pending(budget) : LOADING;
    const left = detail?.spendableRemaining;
    const allocated = detail?.spendableAllocated;
    const hasBudget =
        !budgetPending && left !== undefined && allocated !== undefined;
    // Same count and source as the To sort bar
    const toSort = inbox.data?.available ? inbox.data.pendingCount : 0;
    const pills: SectionPills<SpendSubTab> = {};
    if (toSort > 0) {
        pills.expenses = {
            variant: "butter",
            text: `${formatBadgeCount(toSort)} to sort`,
        };
    }
    if (hasBudget && left < 0) {
        pills.budget = { variant: "over", text: "Over budget" };
    }

    return {
        pills,
        left: hasBudget
            ? {
                  status: "ready",
                  month,
                  left,
                  spent: allocated - left,
                  allocated,
              }
            : {
                  status:
                      budgetPending?.status === "loading" ? "loading" : "none",
              },
        figures: {
            // Set-aside entries don't count as spent, so categories must be known
            expenses: pending(expenses, categories) ?? {
                status: "ready",
                amount: spent,
                label: "spent",
            },
            budget:
                budgetPending ??
                (hasBudget
                    ? {
                          status: "ready",
                          amount: allocated,
                          label: "to spend",
                          isEstimate: true,
                      }
                    : NONE),
        },
    };
}

export function useAccountsFigures(): {
    figures: Record<AccountsSubTab, SectionFigure>;
    pills: SectionPills<AccountsSubTab>;
} {
    const { perspective, activeMember } = useHousehold();
    const month = useCurrentMonth();
    const accounts = useAccountsQuery(perspective);
    const cards = useCreditCardsQuery();
    const statements = useCreditCardStatementsQuery();
    const pools = useMilesPoolsQuery();

    const debt = calculateCardDebt(
        filterStatementsForPerspective(
            statements.data ?? [],
            perspective,
            activeMember?.id,
        ),
        month,
    );
    // Closed cards too: their unpaid bills are still owed
    const visibleCards = (cards.data ?? []).filter(
        (c) =>
            perspective === "household" ||
            (activeMember && (!c.owner_id || c.owner_id === activeMember.id)),
    );
    const unpaid = unpaidOnCards(
        visibleCards,
        statements.data ?? [],
        getTodayDateString(),
    );
    const visiblePools = filterPoolsForPerspective(
        pools.data?.pools ?? [],
        perspective,
        activeMember?.id,
    );
    const bestAirline = buildAirlineOverview(visiblePools, AIRLINE_CODES)[0];

    const pills: SectionPills<AccountsSubTab> = {};
    if (!pending(cards, statements)) {
        // Same bills and dates as the notifications and Credit Cards
        const bills = getUnpaidCardCycles(
            visibleCards,
            statements.data ?? [],
            getTodayDateString(),
        );
        const overdue = bills.filter((b) => b.daysUntilDue < 0).length;
        const dueSoon = bills.filter(
            (b) => b.daysUntilDue >= 0 && b.daysUntilDue <= DUE_SOON_DAYS,
        ).length;
        if (overdue > 0) {
            pills.credit_cards = {
                variant: "over",
                text: `${overdue} overdue`,
            };
        } else if (dueSoon > 0) {
            pills.credit_cards = {
                variant: "coral",
                text: `${dueSoon} due soon`,
            };
        }
    }
    // The same pool the Miles page warns about
    const expiry = pending(pools) ? null : getSoonestExpiry(visiblePools);
    if (expiry) {
        pills.miles =
            expiry.status === "expired"
                ? { variant: "over", text: "Expired" }
                : { variant: "near", text: "Expiring soon" };
    }

    const figures: Record<AccountsSubTab, SectionFigure> = {
        accounts:
            pending(accounts, statements) ??
            (accounts.data?.length
                ? {
                      status: "ready",
                      amount: calculateFilteredNetWorth(
                          accounts.data,
                          [],
                          debt,
                      ),
                      label: "total",
                  }
                : NONE),
        credit_cards:
            pending(cards, statements) ??
            (openCards(visibleCards).length || unpaid > 0
                ? {
                      status: "ready",
                      amount: unpaid,
                      label: "unpaid",
                  }
                : NONE),
        miles:
            pending(pools) ??
            (bestAirline
                ? {
                      status: "ready",
                      text: formatMilesCount(bestAirline.totalMiles),
                      label: "miles",
                  }
                : NONE),
    };
    return { figures, pills };
}

export function usePlanFigures(
    roadmap: RoadmapState,
    funded: GoalsFundedState,
): {
    figures: Record<PlanSubTab, SectionFigure>;
    pills: SectionPills<PlanSubTab>;
} {
    const { perspective, activeMember } = useHousehold();
    const month = useCurrentMonth();
    const goals = useGoalsQuery();
    const piggy = usePiggyBanksQuery();
    const recurring = useRecurringItemsQuery();
    const bonus = useBonusEventsQuery();
    const categories = useCategoriesQuery();
    const months = useMemo(() => baselineMonths(getTodayDateString()), []);
    const history = useBudgetHistoryQuery(months);
    const combined = perspective === "household";

    const activeGoals = (goals.data ?? []).filter(
        (g) =>
            g.status !== "achieved" &&
            (combined || goalVisibleToMember(g, activeMember?.id)),
    ).length;
    const piggies = filterPiggiesForPerspective(
        piggy.data?.piggies ?? [],
        perspective,
        activeMember?.id,
    ).filter((p) => !p.smashed_at);
    const outflows = (recurring.data ?? []).filter(
        (item) =>
            isDeductionType(item.type) &&
            getRecurringItemStatus(item, month) === "active",
    );
    const ownerScope = combined ? "household" : activeMember?.id;
    const monthly = ownerScope
        ? sum(outflows.map((i) => getRecurringMonthlyShare(i, ownerScope)))
        : 0;
    const bonusYtd = summarizeBonusesYtd(
        (bonus.data?.events ?? []).filter(
            (e) => combined || e.recipient_id === activeMember?.id,
        ),
        Number(month.slice(0, 4)),
        [],
    ).household;

    const pills: SectionPills<PlanSubTab> = {};
    // The verdict moves while its savings inputs load
    if (
        funded.status === "ready" &&
        !pending(recurring, categories, history) &&
        roadmap.result.verdict === "short"
    ) {
        pills.goals = {
            variant: "over",
            shortfall: roadmap.result.shortfallPerMonth,
        };
    }
    const hasFullPiggy =
        !pending(piggy) &&
        piggies.some(
            (p) =>
                piggyProgress(
                    piggyTotal(piggy.data?.coins ?? [], p.id),
                    p.target_amount,
                ).isFull,
        );
    if (hasFullPiggy) pills.piggy = { variant: "ok", text: "Full" };

    const figures: Record<PlanSubTab, SectionFigure> = {
        goals:
            pending(goals) ??
            (activeGoals > 0
                ? {
                      status: "ready",
                      text: String(activeGoals),
                      label: "active",
                  }
                : NONE),
        piggy:
            pending(piggy) ??
            (piggies.length > 0
                ? {
                      status: "ready",
                      amount: sum(
                          piggies.map((p) =>
                              piggyTotal(piggy.data?.coins ?? [], p.id),
                          ),
                      ),
                      label: "saved",
                  }
                : NONE),
        recurring:
            pending(recurring) ??
            (monthly > 0
                ? { status: "ready", amount: monthly, label: "a month" }
                : NONE),
        bonus:
            pending(bonus) ??
            (bonusYtd.count > 0
                ? {
                      status: "ready",
                      amount: bonusYtd.net,
                      label: "net this year",
                  }
                : NONE),
    };
    return { figures, pills };
}
