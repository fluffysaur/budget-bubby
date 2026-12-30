/**
 * The one figure each section-menu row shows. Every figure matches one on the
 * page it opens, for the active perspective and this month.
 * Nothing to show (failed, offline, or nothing added yet) is `none`: the row
 * still opens its page.
 */

import { useMemo } from "react";
import { useHousehold } from "../context/HouseholdContext";
import { calculateFilteredNetWorth } from "../lib/accountTypeFilter";
import { summarizeBonusesYtd } from "../lib/bonusFormulas";
import { getLatestClosedMonth } from "../lib/creditCardCycles";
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
} from "../lib/milesMath";
import { AIRLINE_PROGRAMS } from "../lib/milesPresets";
import { filterPiggiesForPerspective, piggyTotal } from "../lib/piggyBank";
import {
    getRecurringItemStatus,
    getRecurringMonthlyShare,
    isDeductionType,
} from "../lib/recurringItems";
import type {
    AccountsSubTab,
    PlanSubTab,
    SpendSubTab,
} from "../lib/sectionPaths";
import type { CreditCard, CreditCardStatement } from "../types/finance";
import { useAccountsQuery } from "./finance/accounts";
import { useBudgetDetailQuery, useRecurringItemsQuery } from "./finance/budget";
import {
    useCreditCardsQuery,
    useCreditCardStatementsQuery,
} from "./finance/cards";
import { useCategoriesQuery } from "./finance/categories";
import { useExpensesQuery } from "./finance/expenses";
import { useGoalsQuery } from "./finance/goals";
import { useMilesPoolsQuery } from "./finance/miles";
import { usePiggyBanksQuery } from "./finance/piggy";
import { useBonusEventsQuery } from "./finance/settleUps";
import { useCurrentMonth } from "./useCurrentMonth";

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

/** Unpaid bills on each card's latest statement, as on Credit Cards. */
function unpaidOnCards(
    cards: CreditCard[],
    statements: CreditCardStatement[],
    today: string,
): number {
    return sum(
        cards.map((card) => {
            const month = getLatestClosedMonth(card, today);
            const stmt = statements.find(
                (s) => s.card_id === card.id && s.month === month,
            );
            return stmt && !stmt.is_paid ? stmt.statement_amount : 0;
        }),
    );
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
} {
    const { perspective, activeMember, members } = useHousehold();
    const month = useCurrentMonth();
    const memberIds = useMemo(() => members.map((m) => m.id), [members]);
    const expensesFilter = useMemo(() => ({ month }), [month]);
    const expenses = useExpensesQuery(expensesFilter);
    const categories = useCategoriesQuery();
    const hasMembers = memberIds.length > 0;
    const budget = useBudgetDetailQuery(
        month,
        perspective,
        activeMember?.id,
        memberIds,
        { enabled: hasMembers },
    );

    const spent = sum(
        (expenses.data ?? [])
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

    return {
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

export function useAccountsFigures(): Record<AccountsSubTab, SectionFigure> {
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
    const visibleCards = (cards.data ?? []).filter(
        (c) =>
            perspective === "household" ||
            (activeMember && (!c.owner_id || c.owner_id === activeMember.id)),
    );
    const bestAirline = buildAirlineOverview(
        filterPoolsForPerspective(
            pools.data?.pools ?? [],
            perspective,
            activeMember?.id,
        ),
        AIRLINE_CODES,
    )[0];

    return {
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
            (visibleCards.length
                ? {
                      status: "ready",
                      amount: unpaidOnCards(
                          visibleCards,
                          statements.data ?? [],
                          getTodayDateString(),
                      ),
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
}

export function usePlanFigures(): Record<PlanSubTab, SectionFigure> {
    const { perspective, activeMember } = useHousehold();
    const month = useCurrentMonth();
    const goals = useGoalsQuery();
    const piggy = usePiggyBanksQuery();
    const recurring = useRecurringItemsQuery();
    const bonus = useBonusEventsQuery();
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

    return {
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
}
