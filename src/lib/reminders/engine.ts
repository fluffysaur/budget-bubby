/**
 * Reminder engine: fetches a member's data from a data source and runs the
 * rules. Has no dependency on the browser or the app's service singleton, so
 * the server-side send-reminders bundle can use it too.
 */

import {
    getCurrentMonth,
    formatISODate,
    formatMonth,
    getTodayDateString,
} from "../dateUtils";
import {
    baselineMonths,
    baselineCoveredThrough,
    buildRoadmapInput,
    computeBaseline,
    goalStatusChanges,
    type GoalStatusChange,
} from "../roadmap";
import {
    addHalvesToSummary,
    findHalvesToSort,
    HALVES_IN_SORT,
    supportsYourHalf,
} from "../inbox/yourHalf";
import { goalPath, sectionPagePath, setAsidePath } from "../sectionPaths";
import {
    checkBubbyReminder,
    checkInboxReminder,
    checkBalanceUpdateReminder,
    checkCreditCardDueReminders,
    checkPendingCreditCardDueReminders,
    checkMissingCreditCardStatements,
    checkPartnerSharedSpendReminders,
    checkSettlementReminder,
    checkBudgetLimitReminders,
    checkRecurringBillsReminders,
    checkGoalPacingReminders,
    checkMonthlyBudgetReviewReminder,
    checkAllocationFundingReminder,
    DEFAULT_CC_DUE_REMINDER_DAYS,
    type AppReminder,
} from "./rules";
import type {
    AccountSnapshot,
    CreditCardStatement,
    Expense,
    Household,
    HouseholdMember,
    InboxSummary,
    NotificationPreferences,
    RecurringItem,
    SavingsGoal,
} from "../../types/finance";
import type { FinanceService } from "../../services/financeService";

/** The finance service reads the reminder engine needs. */
export type ReminderDataSource = Pick<
    FinanceService,
    | "getNotificationPreferences"
    | "getNotificationLog"
    | "getAllAccountSnapshots"
    | "getCreditCardStatements"
    | "getCreditCards"
    | "getHouseholdOverview"
    | "getExpenses"
    | "getRecurringItems"
    | "getGoals"
    | "getDailyCheckins"
    | "getMonthlyBudget"
> &
    Partial<
        Pick<
            FinanceService,
            | "getInboxSummary"
            | "getAccounts"
            | "getCategories"
            | "getMonthlyBudgetHistory"
        >
    >;

const NO_INBOX: InboxSummary = {
    available: false,
    pendingCount: 0,
    pendingTotalSgd: 0,
    oldestCapturedAt: null,
};

/** The member's own pending captures. Never throws: before the migration (or on any error) there is no inbox. */
async function safeInboxSummary(
    source: ReminderDataSource,
    memberId: string,
): Promise<InboxSummary> {
    if (!source.getInboxSummary) return NO_INBOX;
    try {
        return await source.getInboxSummary(memberId);
    } catch {
        return NO_INBOX;
    }
}

/** The same count as the app's: captures, plus halves once Sort shows them. */
async function withHalvesToSort(
    source: ReminderDataSource,
    summary: InboxSummary,
    expenses: Expense[],
    member: HouseholdMember | undefined,
): Promise<InboxSummary> {
    if (!HALVES_IN_SORT || !source.getCategories || !supportsYourHalf(member)) {
        return summary;
    }
    try {
        const halves = findHalvesToSort(
            expenses,
            await source.getCategories(),
            member,
        );
        return addHalvesToSummary(summary, halves, member.id);
    } catch {
        return summary;
    }
}

/**
 * Roadmap goals whose status changed at the latest balance update. Needs the
 * household's accounts, categories and budget history; without them (or on
 * any error) there are no status alerts.
 */
async function safeGoalStatusChanges(
    source: ReminderDataSource,
    data: {
        today: string;
        snapshots: AccountSnapshot[];
        statements: CreditCardStatement[];
        goals: SavingsGoal[];
        expenses: Expense[];
        recurringItems: RecurringItem[];
        household?: Household | null;
    },
): Promise<GoalStatusChange[]> {
    if (
        !source.getAccounts ||
        !source.getCategories ||
        !source.getMonthlyBudgetHistory
    ) {
        return [];
    }
    try {
        const [accounts, categories, rows, householdSnapshots] =
            await Promise.all([
                source.getAccounts("household"),
                source.getCategories(),
                source.getMonthlyBudgetHistory(baselineMonths(data.today)),
                source.getAllAccountSnapshots("household"),
            ]);
        const baseline = computeBaseline({
            today: data.today,
            rows,
            categories,
            expenses: data.expenses,
            recurringItems: data.recurringItems,
        });
        const snapshots =
            householdSnapshots.length > 0 ? householdSnapshots : data.snapshots;
        const input = buildRoadmapInput({
            today: data.today,
            accounts,
            snapshots,
            statements: data.statements,
            goals: data.goals,
            expenses: data.expenses,
            monthlySavings: baseline.monthlySavings,
            recurringItems: data.recurringItems,
            coveredThrough: baselineCoveredThrough(baseline, data.today),
            household: data.household,
        });
        return goalStatusChanges(input, accounts, snapshots, data.statements);
    } catch {
        return [];
    }
}

/**
 * App path a reminder opens, from the bell or a tapped push.
 */
export function getReminderUrl(reminder: AppReminder): string {
    switch (reminder.actionType) {
        case "update_balances":
            return sectionPagePath("accounts", "accounts");
        case "view_cc":
            return sectionPagePath("accounts", "credit_cards");
        case "view_settlement":
        case "view_expenses":
            return sectionPagePath("spend", "expenses");
        case "view_budget":
            return sectionPagePath("spend", "budget");
        case "view_set_aside":
            return setAsidePath();
        case "view_inbox":
            return "/inbox";
        case "view_recurring":
            return sectionPagePath("plan", "recurring");
        case "view_goals": {
            const goalId = reminder.data?.goalId;
            return goalPath(typeof goalId === "string" ? goalId : undefined);
        }
        case "check_in":
        default:
            return "/";
    }
}

/**
 * CC due reminder offsets. Rows saved before cc_due_reminder_days existed
 * fall back to the legacy single lead time.
 */
export function getCcDueReminderDays(prefs: NotificationPreferences): number[] {
    if (Array.isArray(prefs.cc_due_reminder_days))
        return prefs.cc_due_reminder_days;
    if (prefs.cc_due_days_before) return [prefs.cc_due_days_before];
    return DEFAULT_CC_DUE_REMINDER_DAYS;
}

export interface ComputeRemindersOptions {
    /** The member whose reminders these are. Empty yields no reminders. */
    memberId: string;
    currentHour?: number;
    referenceDate?: Date;
    /** Pending inbox items (wired by the inbox feature; 0 until then). */
    inboxPending?: number;
}

/**
 * Computes all active, non-dismissed reminders for a member from any data
 * source: the app's finance service in the browser, or the Supabase service
 * with a server client in the send-reminders function. Throws on fetch errors.
 */
export async function computeRemindersFrom(
    source: ReminderDataSource,
    options: ComputeRemindersOptions,
): Promise<AppReminder[]> {
    const memberId = options.memberId;
    if (!memberId) return [];
    const referenceDate = options.referenceDate;
    const currentMonth = referenceDate
        ? formatMonth(referenceDate)
        : getCurrentMonth();
    const todayStr = referenceDate ? formatISODate(referenceDate) : undefined;

    const [
        prefs,
        log,
        snapshots,
        statements,
        cards,
        overview,
        expenses,
        recurringItems,
        goals,
        allCheckins,
        monthlyBudget,
        captures,
    ] = await Promise.all([
        source.getNotificationPreferences(memberId),
        source.getNotificationLog(memberId),
        source.getAllAccountSnapshots(memberId),
        source.getCreditCardStatements(),
        source.getCreditCards(),
        source.getHouseholdOverview(),
        source.getExpenses(),
        source.getRecurringItems(),
        source.getGoals(),
        source.getDailyCheckins(),
        source.getMonthlyBudget(currentMonth, memberId),
        safeInboxSummary(source, memberId),
    ]);

    const members = overview.members || [];
    const inboxSummary = await withHalvesToSort(
        source,
        captures,
        expenses,
        members.find((m) => m.id === memberId),
    );
    const candidates: (AppReminder | null)[] = [];
    const ccDueDays = getCcDueReminderDays(prefs);

    if (prefs.streak_and_logging) {
        if (inboxSummary.available && inboxSummary.pendingCount > 0) {
            candidates.push(
                checkInboxReminder(
                    inboxSummary,
                    options.currentHour,
                    memberId,
                    todayStr,
                    prefs.checkin_time,
                    referenceDate,
                ),
            );
        } else {
            candidates.push(
                checkBubbyReminder(
                    allCheckins,
                    expenses,
                    options.currentHour,
                    memberId,
                    todayStr,
                    prefs.checkin_time,
                    options.inboxPending ?? inboxSummary.pendingCount,
                ),
            );
        }
    }

    if (prefs.monthly_balance_updates) {
        candidates.push(
            checkBalanceUpdateReminder(snapshots, referenceDate, memberId),
        );
    }

    if (prefs.cc_payment_due) {
        candidates.push(
            ...checkCreditCardDueReminders(
                statements,
                todayStr,
                ccDueDays,
                memberId,
            ),
            ...checkPendingCreditCardDueReminders(
                cards,
                statements,
                todayStr,
                ccDueDays,
                memberId,
            ),
        );
    }

    if (prefs.cc_missing_statement) {
        candidates.push(
            ...checkMissingCreditCardStatements(
                cards,
                statements,
                referenceDate,
                memberId,
            ),
        );
    }

    if (prefs.partner_shared_spend) {
        candidates.push(
            ...checkPartnerSharedSpendReminders(
                expenses,
                members,
                memberId,
                todayStr,
            ),
            checkSettlementReminder(
                overview.settlementSummary,
                prefs.settlement_threshold_sgd || 200,
                referenceDate,
                memberId,
            ),
        );
    }

    if (prefs.budget_limit_alerts) {
        candidates.push(
            ...checkBudgetLimitReminders(
                monthlyBudget,
                prefs.budget_warning_pct || 80,
                memberId,
            ),
        );
    }

    if (prefs.recurring_bills_due) {
        candidates.push(
            ...checkRecurringBillsReminders(
                recurringItems,
                referenceDate,
                memberId,
            ),
        );
    }

    if (prefs.goal_pacing_alerts) {
        const changes = await safeGoalStatusChanges(source, {
            today: todayStr ?? getTodayDateString(),
            snapshots,
            statements,
            goals,
            expenses,
            recurringItems,
            household: overview.household,
        });
        candidates.push(...checkGoalPacingReminders(goals, changes));
    }

    if (prefs.monthly_budget_review) {
        candidates.push(
            checkMonthlyBudgetReviewReminder(
                monthlyBudget,
                referenceDate,
                memberId,
            ),
        );
    }

    if (prefs.allocation_funding_alerts ?? true) {
        candidates.push(
            checkAllocationFundingReminder(
                monthlyBudget,
                referenceDate,
                memberId,
                prefs.payday_day,
                prefs.funding_nudge_offset_days,
            ),
        );
    }

    const dismissed = new Set(
        log
            .filter((entry) => entry.dismissed_at)
            .map((entry) => entry.reminder_key),
    );
    return candidates.filter(
        (r): r is AppReminder => r !== null && !dismissed.has(r.id),
    );
}
