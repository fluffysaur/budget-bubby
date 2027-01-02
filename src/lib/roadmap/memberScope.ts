/**
 * Narrows Roadmap source data to one member, so the same engine projects a
 * personal Roadmap: only the member's own money, funding their individual
 * goals and their share of household goals. Joint accounts stay out.
 */

import {
    getExpenseCategoryForMember,
    getMemberExpenseShare,
} from "../financialFormulas";
import { goalVisibleToMember, memberSharePct } from "../goalShares";
import { withoutPlannedPayments } from "../recurringLinks";
import type {
    Account,
    AccountSnapshot,
    BonusEvent,
    Category,
    CreditCardStatement,
    Expense,
    MonthlyBudgetHistoryRow,
    RecurringItem,
    SavingsGoal,
} from "../../types/finance";

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface RoadmapSourceData {
    accounts: Account[];
    snapshots: AccountSnapshot[];
    statements: CreditCardStatement[];
    goals: SavingsGoal[];
    expenses: Expense[];
    recurringItems: RecurringItem[];
    bonusEvents: BonusEvent[];
    rows: MonthlyBudgetHistoryRow[];
}

/** A member's strictly personal accounts: owned by them and not joint. */
export function isPersonalAccount(account: Account, memberId: string): boolean {
    return account.owner_id === memberId && !account.is_joint;
}

/**
 * Household goals are scaled to the member's share (target and OA cap); a
 * goal the member has no share in is dropped.
 */
export function scopeGoalsToMember(
    goals: SavingsGoal[],
    memberId: string,
    memberIds: string[],
): SavingsGoal[] {
    const out: SavingsGoal[] = [];
    for (const g of goals) {
        if (!goalVisibleToMember(g, memberId)) continue;
        const pct = memberSharePct(g, memberId, memberIds);
        if (pct <= 0) continue;
        if (pct >= 100) {
            out.push(g);
            continue;
        }
        const f = pct / 100;
        out.push({
            ...g,
            target_amount: round2((Number(g.target_amount) || 0) * f),
            cpf_oa_cap:
                g.cpf_oa_cap != null && Number.isFinite(Number(g.cpf_oa_cap))
                    ? round2(Number(g.cpf_oa_cap) * f)
                    : g.cpf_oa_cap,
        });
    }
    return out;
}

/**
 * Each expense at the member's effective share (payer + split_ratio) and in
 * the category it counts in for them; expenses with no share are dropped.
 */
export function scopeExpensesToMember(
    expenses: Expense[],
    memberId: string,
    categories: Category[] = [],
): Expense[] {
    const out: Expense[] = [];
    for (const e of expenses) {
        const amount = getMemberExpenseShare(e, memberId, memberId);
        if (amount <= 0) continue;
        out.push({
            ...e,
            amount,
            category_id:
                getExpenseCategoryForMember(e, memberId, categories) ?? null,
        });
    }
    return out;
}

export function scopeRoadmapToMember(
    data: RoadmapSourceData,
    memberId: string,
    memberIds: string[],
    categories: Category[] = [],
): RoadmapSourceData {
    const accounts = data.accounts.filter((a) =>
        isPersonalAccount(a, memberId),
    );
    const accountIds = new Set(accounts.map((a) => a.id));
    return {
        accounts,
        snapshots: data.snapshots.filter((s) => accountIds.has(s.account_id)),
        statements: data.statements.filter(
            (s) => s.card?.owner_id === memberId,
        ),
        goals: scopeGoalsToMember(data.goals, memberId, memberIds),
        // Before the items are narrowed, or a payment for a joint item would count
        expenses: scopeExpensesToMember(
            withoutPlannedPayments(data.expenses, data.recurringItems),
            memberId,
            categories,
        ),
        recurringItems: data.recurringItems.filter(
            (r) => r.owner_id === memberId,
        ),
        bonusEvents: data.bonusEvents.filter(
            (b) => b.recipient_id === memberId,
        ),
        rows: data.rows.filter((r) => r.budget.owner_id === memberId),
    };
}
