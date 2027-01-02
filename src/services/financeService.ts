/**
 * Dual-Mode Finance Service Dispatcher for Budget Bubby.
 * Seamlessly switches between Supabase PostgreSQL and In-Memory / LocalStorage Mock.
 */

import type {
    Account,
    CloseAccountInput,
    CreateAccountInput,
    UpdateAccountInput,
    AccountSnapshot,
    AccountSnapshotUpdate,
    BaseBudgetProfile,
    BaseProfileAllocation,
    BulkBalanceUpdateItem,
    ArchiveCategoryInput,
    Category,
    CategoryArchive,
    CreateCategoryInput,
    RestoreCategoryInput,
    UpdateCategoryInput,
    CreateExpenseInput,
    UpdateExpenseInput,
    DeleteSharedCategoryRuleInput,
    CreateGoalInput,
    CreateRecurringItemInput,
    Expense,
    ExpenseFilter,
    Household,
    HouseholdOverview,
    HouseholdSettingsInput,
    MonthlyBudget,
    MonthlyBudgetDetail,
    MonthlyBudgetHistoryRow,
    Perspective,
    RecurringItem,
    SavingsGoal,
    CreditCard,
    CreateCreditCardInput,
    CreditCardStatement,
    UpsertCreditCardStatementInput,
    BubbySnack,
    BubbySnacksResult,
    DailyCheckin,
    CheckinType,
    NotificationPreferences,
    UpdateNotificationPreferencesInput,
    NotificationLogEntry,
    NotificationLogRef,
    PushSubscriptionInput,
    BonusEvent,
    SetSharedCategoryRuleInput,
    SettleUpRecordInput,
    SettleUpsResult,
    SharedCategoryRule,
    SortSharedHalfInput,
    UnsortedHalvesFilter,
    BonusEventsResult,
    BonusSplitShare,
    SaveBonusEventInput,
    MilesPool,
    CreateMilesPoolInput,
    UpdateMilesPoolInput,
    BulkMilesBalanceUpdateItem,
    MilesPoolsResult,
    MilesTransfer,
    CreateMilesTransferInput,
    MilesTransfersResult,
    MilesGoal,
    CreateMilesGoalInput,
    UpdateMilesGoalInput,
    MilesGoalsResult,
    PiggyBank,
    PiggyCoin,
    PiggyBanksResult,
    CreatePiggyBankInput,
    UpdatePiggyBankInput,
    AddPiggyCoinInput,
    SmashPiggyResult,
} from "../types/finance";
import type { ProfileColour } from "../lib/personalColours";
import { isSupabaseConfigured } from "./supabaseClient";
import { supabaseFinanceService } from "./supabaseFinanceService";
import { offlineSyncQueue, registerBackendResolver } from "./offlineSyncQueue";
import { queryClient } from "../lib/queryClient";
import type { InboxService } from "./inbox/inboxService";
import type { HouseholdLocaleSettings } from "../lib/householdLocale";
import { emitInboxEvent, type InboxEventMap } from "../lib/inbox/inboxEvents";
import { isDayLogged } from "../lib/logging/dayLogged";

export interface FinanceService extends InboxService {
    getHouseholdSettings(): Promise<HouseholdLocaleSettings>;
    getHouseholdOverview(): Promise<HouseholdOverview>;
    updateHouseholdSettings(
        settings: HouseholdSettingsInput,
    ): Promise<Household>;
    hatchMemberBubby(memberId: string): Promise<string>;
    /** Saves a member's My Bubby colour. Rejects when it can't be saved. */
    setMemberProfileColour(
        memberId: string,
        colour: ProfileColour,
    ): Promise<void>;
    getAccounts(perspective: Perspective): Promise<Account[]>;
    createAccount(input: CreateAccountInput): Promise<Account>;
    updateAccount(id: string, updates: UpdateAccountInput): Promise<Account>;
    /** Saves the order of one type group. Never changes `updated_at`. */
    reorderAccounts(ids: string[]): Promise<void>;
    deleteAccount(id: string): Promise<void>;
    /** False until the database can close accounts and cards: hide Close. */
    supportsClosing(): Promise<boolean>;
    /**
     * Closes an account today at S$0, adding what was left to `moveTo` in the
     * same step: either all of it saves or none of it does.
     */
    closeAccount(id: string, input: CloseAccountInput): Promise<Account>;
    /** Brings a closed account back at S$0. */
    reopenAccount(id: string): Promise<Account>;
    updateAccountBalance(
        accountId: string,
        newBalance: number,
        notes?: string,
        date?: string,
    ): Promise<Account>;
    bulkUpdateAccountBalances(
        updates: BulkBalanceUpdateItem[],
        snapshotDate: string,
    ): Promise<Account[]>;
    /** Edits one snapshot; moves `accounts.balance` if the newest snapshot changed. */
    updateAccountSnapshot(
        snapshotId: string,
        updates: AccountSnapshotUpdate,
    ): Promise<AccountSnapshot>;
    /** Deletes one snapshot; refuses the last one, and re-syncs the live balance. */
    deleteAccountSnapshot(snapshotId: string): Promise<void>;
    getAccountSnapshots(accountId: string): Promise<AccountSnapshot[]>;
    getAllAccountSnapshots(
        perspective?: Perspective,
    ): Promise<AccountSnapshot[]>;
    getBaseProfiles(): Promise<BaseBudgetProfile[]>;
    getBaseAllocations(profileId?: string): Promise<BaseProfileAllocation[]>;
    getCategories(): Promise<Category[]>;
    addCategory(input: CreateCategoryInput): Promise<Category>;
    updateCategory(id: string, updates: UpdateCategoryInput): Promise<Category>;
    /** Only a category nobody ever used: the database refuses others. */
    deleteCategory(id: string): Promise<void>;
    /** Categories `deleteCategory` accepts. Empty before the archive migration. */
    getUnusedCategoryIds(): Promise<string[]>;
    /** False while the live DB lacks the archive tables. */
    supportsCategoryArchives(): Promise<boolean>;
    /** Takes a category out of one member's budget; past months keep it. */
    archiveCategory(input: ArchiveCategoryInput): Promise<CategoryArchive>;
    /** Puts it back from this month on, at 0%. */
    restoreCategory(input: RestoreCategoryInput): Promise<void>;
    seedDefaultCategories(): Promise<Category[]>;
    updateBaseProfile(
        profile: BaseBudgetProfile,
        allocations: BaseProfileAllocation[],
    ): Promise<void>;
    getMonthlyBudget(
        month: string,
        memberId?: string,
        options?: { expenses?: Expense[] },
    ): Promise<MonthlyBudgetDetail>;
    /** Stored budgets for these months, all members. Read-only: never creates rows. */
    getMonthlyBudgetHistory(
        months: string[],
    ): Promise<MonthlyBudgetHistoryRow[]>;
    updateMonthlyBudget(
        budget: Partial<MonthlyBudget> & { id?: string },
    ): Promise<void>;
    getExpenses(filter?: ExpenseFilter): Promise<Expense[]>;
    addExpense(expense: CreateExpenseInput): Promise<Expense>;
    updateExpense(id: string, updates: UpdateExpenseInput): Promise<Expense>;
    bulkAddExpenses(expenses: CreateExpenseInput[]): Promise<Expense[]>;
    deleteExpense(id: string): Promise<void>;
    // Your half of shared spends (#514)
    /**
     * Shared spends the other member paid, without My Category, from any month.
     * `findHalvesToSort` decides which of them to ask about.
     */
    getUnsortedHalves(filter: UnsortedHalvesFilter): Promise<Expense[]>;
    /** Sets where the member's half counts; changes nothing else on the spend. */
    sortSharedHalf(input: SortSharedHalfInput): Promise<Expense>;
    /** The member's remembered choices. Empty before the migration. */
    getSharedCategoryRules(memberId: string): Promise<SharedCategoryRule[]>;
    /**
     * Remembers a choice for later spends and sorts the ones still waiting in
     * that category. Returns their ids (none yet when it is queued offline).
     */
    setSharedCategoryRule(input: SetSharedCategoryRuleInput): Promise<string[]>;
    /** Spends it already sorted stay as they are. */
    deleteSharedCategoryRule(
        input: DeleteSharedCategoryRuleInput,
    ): Promise<void>;
    settleSharedExpenses(
        member1Id: string,
        member2Id: string,
        expenseIds?: string[],
        record?: SettleUpRecordInput,
    ): Promise<void>;
    getSettleUps(): Promise<SettleUpsResult>;
    getGoals(): Promise<SavingsGoal[]>;
    getGoal(id: string): Promise<SavingsGoal | null>;
    addGoal(goal: CreateGoalInput): Promise<SavingsGoal>;
    updateGoal(id: string, updates: Partial<SavingsGoal>): Promise<SavingsGoal>;
    /** Items with the spends linked to them (`payments`). */
    getRecurringItems(): Promise<RecurringItem[]>;
    /** False while the live DB lacks the columns linking spends to items. */
    supportsSpendLinks(): Promise<boolean>;
    addRecurringItem(
        recurringItem: CreateRecurringItemInput,
    ): Promise<RecurringItem>;
    updateRecurringItem(
        id: string,
        updates: Partial<RecurringItem>,
    ): Promise<RecurringItem>;
    deleteRecurringItem(id: string): Promise<void>;
    // Credit Cards
    getCreditCards(): Promise<CreditCard[]>;
    addCreditCard(input: CreateCreditCardInput): Promise<CreditCard>;
    updateCreditCard(
        id: string,
        updates: Partial<CreditCard>,
    ): Promise<CreditCard>;
    deleteCreditCard(id: string): Promise<void>;
    /** Closes a card today. Its unpaid statements are still owed. */
    closeCreditCard(id: string): Promise<CreditCard>;
    reopenCreditCard(id: string): Promise<CreditCard>;
    getCreditCardStatements(month?: string): Promise<CreditCardStatement[]>;
    upsertCreditCardStatement(
        input: UpsertCreditCardStatementInput,
    ): Promise<CreditCardStatement>;
    // Bubby snacks (household collection)
    getBubbySnacks(): Promise<BubbySnacksResult>;
    /** Saves snacks, skipping weeks already saved. False if the table is missing. */
    addBubbySnacks(snacks: BubbySnack[]): Promise<boolean>;
    // Daily Check-ins
    getDailyCheckins(memberId?: string): Promise<DailyCheckin[]>;
    recordDailyCheckin(
        memberId: string,
        date: string,
        type: CheckinType,
    ): Promise<DailyCheckin>;
    // Notification Preferences
    getNotificationPreferences(
        memberId: string,
    ): Promise<NotificationPreferences>;
    updateNotificationPreferences(
        memberId: string,
        updates: UpdateNotificationPreferencesInput,
    ): Promise<NotificationPreferences>;
    // Notification Log
    getNotificationLog(memberId: string): Promise<NotificationLogEntry[]>;
    /** Returns true only for the first caller to claim this reminder key. */
    claimNotificationSend(
        memberId: string,
        ref: NotificationLogRef,
    ): Promise<boolean>;
    markNotificationsRead(
        memberId: string,
        refs: NotificationLogRef[],
    ): Promise<void>;
    dismissNotification(
        memberId: string,
        ref: NotificationLogRef,
    ): Promise<void>;
    // Push Subscriptions (one per device)
    savePushSubscription(
        memberId: string,
        subscription: PushSubscriptionInput,
    ): Promise<void>;
    deletePushSubscription(endpoint: string): Promise<void>;
    // Bonus Log
    /** `available: false` when the bonus tables are missing (migration not applied). */
    getBonusEvents(): Promise<BonusEventsResult>;
    saveBonusEvent(input: SaveBonusEventInput): Promise<BonusEvent>;
    deleteBonusEvent(id: string): Promise<void>;
    /** The member's saved split, or the seeded default when none or unavailable. */
    getBonusSplitDefault(memberId: string): Promise<BonusSplitShare[]>;
    saveBonusSplitDefault(
        memberId: string,
        split: BonusSplitShare[],
    ): Promise<void>;
    // Miles Tracker & Goals
    getMilesPools(): Promise<MilesPoolsResult>;
    addMilesPool(input: CreateMilesPoolInput): Promise<MilesPool>;
    updateMilesPool(
        id: string,
        updates: UpdateMilesPoolInput,
    ): Promise<MilesPool>;
    bulkUpdateMilesBalances(
        updates: BulkMilesBalanceUpdateItem[],
    ): Promise<MilesPool[]>;
    deleteMilesPool(id: string): Promise<void>;
    getMilesTransfers(): Promise<MilesTransfersResult>;
    logMilesTransfer(input: CreateMilesTransferInput): Promise<MilesTransfer>;
    deleteMilesTransfer(id: string): Promise<void>;
    getMilesGoals(): Promise<MilesGoalsResult>;
    addMilesGoal(input: CreateMilesGoalInput): Promise<MilesGoal>;
    updateMilesGoal(
        id: string,
        updates: UpdateMilesGoalInput,
    ): Promise<MilesGoal>;
    deleteMilesGoal(id: string): Promise<void>;
    // Piggy Bank
    getPiggyBanks(): Promise<PiggyBanksResult>;
    createPiggyBank(input: CreatePiggyBankInput): Promise<PiggyBank>;
    updatePiggyBank(
        id: string,
        updates: UpdatePiggyBankInput,
    ): Promise<PiggyBank>;
    deletePiggyBank(id: string): Promise<void>;
    addPiggyCoin(input: AddPiggyCoinInput): Promise<PiggyCoin>;
    deletePiggyCoin(id: string): Promise<void>;
    smashPiggyBank(
        id: string,
        smashedBy: string | null,
    ): Promise<SmashPiggyResult>;
}

export function isDemoModeActive(): boolean {
    if (typeof window !== "undefined" && window.sessionStorage) {
        return (
            window.sessionStorage.getItem("budget_bubby_demo_pin") === "true" ||
            window.sessionStorage.getItem("budget_buddy_demo_pin") === "true"
        );
    }
    return false;
}

export function isMockModeActive(): boolean {
    return !isSupabaseConfigured() || isDemoModeActive();
}

let mockFinanceServicePromise: Promise<FinanceService> | null = null;

function loadMockFinanceService(): Promise<FinanceService> {
    if (!mockFinanceServicePromise) {
        mockFinanceServicePromise = import("./mockFinanceService").then(
            (mod) => mod.mockFinanceService,
        );
    }
    return mockFinanceServicePromise;
}

export async function getActiveService(): Promise<FinanceService> {
    return isMockModeActive()
        ? loadMockFinanceService()
        : supabaseFinanceService;
}

registerBackendResolver(getActiveService);

/** True when the cached daily check-ins already have this member and date. */
function isCheckinCached(memberId: string, date: string): boolean {
    try {
        return queryClient
            .getQueriesData<DailyCheckin[]>({
                queryKey: ["finance", "daily-checkins"],
            })
            .some(
                ([, data]) =>
                    Array.isArray(data) && isDayLogged(data, memberId, date),
            );
    } catch {
        return false;
    }
}

/** Runs `save`, then emits day:logged for each (member, date) it logged. */
async function withDayLogged<T>(
    entries: { memberId: string; date: string }[],
    source: InboxEventMap["day:logged"]["source"],
    save: () => Promise<T>,
): Promise<T> {
    const seen = new Set<string>();
    const unique = entries.filter((e) => {
        const key = `${e.memberId}|${e.date}`;
        if (!e.memberId || !e.date || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    const first = unique.map((e) => !isCheckinCached(e.memberId, e.date));
    const res = await save();
    unique.forEach((e, i) =>
        emitInboxEvent("day:logged", { ...e, source, firstForDate: first[i] }),
    );
    return res;
}

function invalidateInboxCache() {
    try {
        queryClient.invalidateQueries({ queryKey: ["finance", "inbox"] });
    } catch {
        // In restricted test environments without QueryClient mounted, fail silently
    }
}

function invalidateFinanceCache() {
    if (!offlineSyncQueue.isOnline()) {
        return;
    }
    try {
        queryClient.invalidateQueries({ queryKey: ["finance"] });
    } catch {
        // In restricted test environments without QueryClient mounted, fail silently
    }
}

export const financeService: FinanceService = {
    getHouseholdSettings: async () =>
        (await getActiveService()).getHouseholdSettings(),
    getHouseholdOverview: async () =>
        (await getActiveService()).getHouseholdOverview(),
    updateHouseholdSettings: async (settings) => {
        const res = await (
            await getActiveService()
        ).updateHouseholdSettings(settings);
        invalidateFinanceCache();
        return res;
    },
    hatchMemberBubby: async (memberId) => {
        const ts = await (await getActiveService()).hatchMemberBubby(memberId);
        invalidateFinanceCache();
        return ts;
    },
    setMemberProfileColour: async (memberId, colour) => {
        await (
            await getActiveService()
        ).setMemberProfileColour(memberId, colour);
        invalidateFinanceCache();
    },
    getAccounts: async (perspective) =>
        (await getActiveService()).getAccounts(perspective),
    createAccount: async (input) => {
        const res = await (await getActiveService()).createAccount(input);
        invalidateFinanceCache();
        return res;
    },
    updateAccount: async (id, updates) => {
        const res = await (await getActiveService()).updateAccount(id, updates);
        invalidateFinanceCache();
        return res;
    },
    reorderAccounts: async (ids) => {
        await (await getActiveService()).reorderAccounts(ids);
        invalidateFinanceCache();
    },
    deleteAccount: async (id) => {
        await (await getActiveService()).deleteAccount(id);
        invalidateFinanceCache();
    },
    supportsClosing: async () => (await getActiveService()).supportsClosing(),
    closeAccount: async (id, input) => {
        const res = await (await getActiveService()).closeAccount(id, input);
        invalidateFinanceCache();
        return res;
    },
    reopenAccount: async (id) => {
        const res = await (await getActiveService()).reopenAccount(id);
        invalidateFinanceCache();
        return res;
    },
    updateAccountBalance: async (accountId, newBalance, notes, date) => {
        const res = await (
            await getActiveService()
        ).updateAccountBalance(accountId, newBalance, notes, date);
        invalidateFinanceCache();
        return res;
    },
    bulkUpdateAccountBalances: async (updates, snapshotDate) => {
        const res = await (
            await getActiveService()
        ).bulkUpdateAccountBalances(updates, snapshotDate);
        invalidateFinanceCache();
        return res;
    },
    updateAccountSnapshot: async (snapshotId, updates) => {
        const res = await (
            await getActiveService()
        ).updateAccountSnapshot(snapshotId, updates);
        invalidateFinanceCache();
        return res;
    },
    deleteAccountSnapshot: async (snapshotId) => {
        await (await getActiveService()).deleteAccountSnapshot(snapshotId);
        invalidateFinanceCache();
    },
    getAccountSnapshots: async (accountId) =>
        (await getActiveService()).getAccountSnapshots(accountId),
    getAllAccountSnapshots: async (perspective) =>
        (await getActiveService()).getAllAccountSnapshots(perspective),
    getBaseProfiles: async () => (await getActiveService()).getBaseProfiles(),
    getBaseAllocations: async (profileId) =>
        (await getActiveService()).getBaseAllocations(profileId),
    getCategories: async () => (await getActiveService()).getCategories(),
    addCategory: async (input) => {
        const res = await (await getActiveService()).addCategory(input);
        invalidateFinanceCache();
        return res;
    },
    updateCategory: async (id, updates) => {
        const res = await (
            await getActiveService()
        ).updateCategory(id, updates);
        invalidateFinanceCache();
        return res;
    },
    deleteCategory: async (id) => {
        await (await getActiveService()).deleteCategory(id);
        invalidateFinanceCache();
    },
    getUnusedCategoryIds: async () =>
        (await getActiveService()).getUnusedCategoryIds(),
    supportsCategoryArchives: async () =>
        (await getActiveService()).supportsCategoryArchives(),
    archiveCategory: async (input) => {
        const res = await (await getActiveService()).archiveCategory(input);
        invalidateFinanceCache();
        return res;
    },
    restoreCategory: async (input) => {
        await (await getActiveService()).restoreCategory(input);
        invalidateFinanceCache();
    },
    seedDefaultCategories: async () => {
        const res = await (await getActiveService()).seedDefaultCategories();
        invalidateFinanceCache();
        return res;
    },
    updateBaseProfile: async (profile, allocations) => {
        await (
            await getActiveService()
        ).updateBaseProfile(profile, allocations);
        invalidateFinanceCache();
    },
    getMonthlyBudget: async (month, memberId, options) =>
        (await getActiveService()).getMonthlyBudget(month, memberId, options),
    getMonthlyBudgetHistory: async (months) =>
        (await getActiveService()).getMonthlyBudgetHistory(months),
    updateMonthlyBudget: async (budget) => {
        await (await getActiveService()).updateMonthlyBudget(budget);
        invalidateFinanceCache();
    },
    getExpenses: async (filter) =>
        (await getActiveService()).getExpenses(filter),
    addExpense: async (expense) => {
        const beforePending = offlineSyncQueue.getPendingSyncCount();
        const res = await withDayLogged(
            [{ memberId: expense.payer_id, date: expense.date }],
            "expense",
            async () =>
                offlineSyncQueue.isReplaying()
                    ? (await getActiveService()).addExpense(expense)
                    : offlineSyncQueue.addExpense(expense),
        );
        const queuedOffline =
            offlineSyncQueue.getPendingSyncCount() > beforePending;
        if (!queuedOffline) {
            invalidateFinanceCache();
        }
        return res;
    },
    updateExpense: async (id, updates) => {
        const beforePending = offlineSyncQueue.getPendingSyncCount();
        let res: Expense;
        if (offlineSyncQueue.isReplaying()) {
            res = await (await getActiveService()).updateExpense(id, updates);
        } else {
            res = await offlineSyncQueue.updateExpense(id, updates);
        }
        const queuedOffline =
            offlineSyncQueue.getPendingSyncCount() > beforePending;
        if (!queuedOffline) {
            invalidateFinanceCache();
        }
        return res;
    },
    bulkAddExpenses: async (expenses) => {
        const beforePending = offlineSyncQueue.getPendingSyncCount();
        const res = await withDayLogged(
            expenses.map((e) => ({ memberId: e.payer_id, date: e.date })),
            "expense",
            async () =>
                offlineSyncQueue.isReplaying()
                    ? (await getActiveService()).bulkAddExpenses(expenses)
                    : offlineSyncQueue.bulkAddExpenses(expenses),
        );
        const queuedOffline =
            offlineSyncQueue.getPendingSyncCount() > beforePending;
        if (!queuedOffline) {
            invalidateFinanceCache();
        }
        return res;
    },
    deleteExpense: async (id) => {
        const beforePending = offlineSyncQueue.getPendingSyncCount();
        if (offlineSyncQueue.isReplaying()) {
            await (await getActiveService()).deleteExpense(id);
        } else {
            await offlineSyncQueue.deleteExpense(id);
        }
        const queuedOffline =
            offlineSyncQueue.getPendingSyncCount() > beforePending;
        if (!queuedOffline) {
            invalidateFinanceCache();
        }
    },
    getUnsortedHalves: async (filter) =>
        (await getActiveService()).getUnsortedHalves(filter),
    sortSharedHalf: async (input) => {
        const res = await offlineSyncQueue.sortSharedHalf(input);
        invalidateFinanceCache();
        return res;
    },
    getSharedCategoryRules: async (memberId) =>
        (await getActiveService()).getSharedCategoryRules(memberId),
    setSharedCategoryRule: async (input) => {
        const res = await offlineSyncQueue.setSharedCategoryRule(input);
        invalidateFinanceCache();
        return res;
    },
    deleteSharedCategoryRule: async (input) => {
        await offlineSyncQueue.deleteSharedCategoryRule(input);
        invalidateFinanceCache();
    },
    settleSharedExpenses: async (m1, m2, expenseIds, record) => {
        await (
            await getActiveService()
        ).settleSharedExpenses(m1, m2, expenseIds, record);
        invalidateFinanceCache();
    },
    getSettleUps: async () => (await getActiveService()).getSettleUps(),
    getGoals: async () => (await getActiveService()).getGoals(),
    getGoal: async (id) => (await getActiveService()).getGoal(id),
    addGoal: async (goal) => {
        const res = await (await getActiveService()).addGoal(goal);
        invalidateFinanceCache();
        return res;
    },
    updateGoal: async (id, updates) => {
        const res = await (await getActiveService()).updateGoal(id, updates);
        invalidateFinanceCache();
        return res;
    },
    getRecurringItems: async () =>
        (await getActiveService()).getRecurringItems(),
    supportsSpendLinks: async () =>
        (await getActiveService()).supportsSpendLinks(),
    addRecurringItem: async (recurringItem) => {
        const res = await (
            await getActiveService()
        ).addRecurringItem(recurringItem);
        invalidateFinanceCache();
        return res;
    },
    updateRecurringItem: async (id, updates) => {
        const res = await (
            await getActiveService()
        ).updateRecurringItem(id, updates);
        invalidateFinanceCache();
        return res;
    },
    deleteRecurringItem: async (id) => {
        await (await getActiveService()).deleteRecurringItem(id);
        invalidateFinanceCache();
    },
    // Credit Cards
    getCreditCards: async () => (await getActiveService()).getCreditCards(),
    addCreditCard: async (input) => {
        const res = await (await getActiveService()).addCreditCard(input);
        invalidateFinanceCache();
        return res;
    },
    updateCreditCard: async (id, updates) => {
        const res = await (
            await getActiveService()
        ).updateCreditCard(id, updates);
        invalidateFinanceCache();
        return res;
    },
    deleteCreditCard: async (id) => {
        await (await getActiveService()).deleteCreditCard(id);
        invalidateFinanceCache();
    },
    closeCreditCard: async (id) => {
        const res = await (await getActiveService()).closeCreditCard(id);
        invalidateFinanceCache();
        return res;
    },
    reopenCreditCard: async (id) => {
        const res = await (await getActiveService()).reopenCreditCard(id);
        invalidateFinanceCache();
        return res;
    },
    getCreditCardStatements: async (month) =>
        (await getActiveService()).getCreditCardStatements(month),
    upsertCreditCardStatement: async (input) => {
        const res = await (
            await getActiveService()
        ).upsertCreditCardStatement(input);
        invalidateFinanceCache();
        return res;
    },
    // Bubby snacks: no offline queue, the local snack cache retries instead
    getBubbySnacks: async () => (await getActiveService()).getBubbySnacks(),
    addBubbySnacks: async (snacks) =>
        (await getActiveService()).addBubbySnacks(snacks),
    // Daily Check-ins
    getDailyCheckins: async (memberId) =>
        (await getActiveService()).getDailyCheckins(memberId),
    recordDailyCheckin: async (memberId, date, type) => {
        const res = await withDayLogged(
            [{ memberId, date }],
            type === "no_spend" ? "no_spend" : "expense",
            async () =>
                offlineSyncQueue.isReplaying()
                    ? (await getActiveService()).recordDailyCheckin(
                          memberId,
                          date,
                          type,
                      )
                    : offlineSyncQueue.recordDailyCheckin(memberId, date, type),
        );
        invalidateFinanceCache();
        return res;
    },
    // Notification Preferences
    getNotificationPreferences: async (memberId) =>
        (await getActiveService()).getNotificationPreferences(memberId),
    updateNotificationPreferences: async (memberId, updates) => {
        const res = await (
            await getActiveService()
        ).updateNotificationPreferences(memberId, updates);
        invalidateFinanceCache();
        return res;
    },
    // Notification Log
    getNotificationLog: async (memberId) =>
        (await getActiveService()).getNotificationLog(memberId),
    claimNotificationSend: async (memberId, ref) =>
        (await getActiveService()).claimNotificationSend(memberId, ref),
    markNotificationsRead: async (memberId, refs) =>
        (await getActiveService()).markNotificationsRead(memberId, refs),
    dismissNotification: async (memberId, ref) =>
        (await getActiveService()).dismissNotification(memberId, ref),
    // Push Subscriptions
    savePushSubscription: async (memberId, subscription) =>
        (await getActiveService()).savePushSubscription(memberId, subscription),
    deletePushSubscription: async (endpoint) =>
        (await getActiveService()).deletePushSubscription(endpoint),
    // Capture Inbox
    getInboxItems: async (status) =>
        (await getActiveService()).getInboxItems(status),
    getInboxSummary: async (memberId) =>
        (await getActiveService()).getInboxSummary(memberId),
    confirmInboxItem: async (itemId, expense) => {
        // The RPC checks in the payer on the purchase date
        const res = await withDayLogged(
            [{ memberId: expense.payer_id, date: expense.date }],
            "inbox",
            async () =>
                offlineSyncQueue.isReplaying()
                    ? (await getActiveService()).confirmInboxItem(
                          itemId,
                          expense,
                      )
                    : offlineSyncQueue.confirmInboxItem(itemId, expense),
        );
        invalidateFinanceCache();
        return res;
    },
    // Online only: a card payment changes a statement, so it is not queued.
    confirmCardPayment: async (itemId, input) => {
        const res = await (await getActiveService()).confirmCardPayment(
            itemId,
            input,
        );
        invalidateFinanceCache();
        return res;
    },
    setInboxItemKind: async (itemId, kind) => {
        await (await getActiveService()).setInboxItemKind(itemId, kind);
        invalidateInboxCache();
    },
    resolveInboxItem: async (itemId, status) => {
        if (offlineSyncQueue.isReplaying()) {
            await (await getActiveService()).resolveInboxItem(itemId, status);
        } else {
            await offlineSyncQueue.resolveInboxItem(itemId, status);
        }
        invalidateInboxCache();
    },
    // Undo and duplicate choices change saved rows, so they are online only,
    // except undoing a confirm that is still waiting in the outbox.
    undoInboxItem: async (itemId) => {
        await offlineSyncQueue.undoInboxItem(itemId);
        invalidateFinanceCache();
    },
    replaceLoggedExpense: async (itemId, expenseId, expense) => {
        const res = await (
            await getActiveService()
        ).replaceLoggedExpense(itemId, expenseId, expense);
        invalidateFinanceCache();
        return res;
    },
    dismissInboxDuplicate: async (itemIds, dismissed) => {
        await (
            await getActiveService()
        ).dismissInboxDuplicate(itemIds, dismissed);
        invalidateInboxCache();
    },
    getMerchantRules: async () => (await getActiveService()).getMerchantRules(),
    upsertMerchantRule: async (rule) => {
        const res = await (await getActiveService()).upsertMerchantRule(rule);
        invalidateInboxCache();
        return res;
    },
    deleteMerchantRule: async (id) => {
        await (await getActiveService()).deleteMerchantRule(id);
        invalidateInboxCache();
    },
    listCaptureTokens: async (memberId) =>
        (await getActiveService()).listCaptureTokens(memberId),
    createCaptureToken: async (label, memberId) => {
        const res = await (
            await getActiveService()
        ).createCaptureToken(label, memberId);
        invalidateInboxCache();
        return res;
    },
    revokeCaptureToken: async (id) => {
        await (await getActiveService()).revokeCaptureToken(id);
        invalidateInboxCache();
    },
    // Bonus Log (online only: an atomic RPC plus goal changes is not safe to replay blind)
    getBonusEvents: async () => (await getActiveService()).getBonusEvents(),
    saveBonusEvent: async (input) => {
        const res = await (await getActiveService()).saveBonusEvent(input);
        invalidateFinanceCache();
        return res;
    },
    deleteBonusEvent: async (id) => {
        await (await getActiveService()).deleteBonusEvent(id);
        invalidateFinanceCache();
    },
    getBonusSplitDefault: async (memberId) =>
        (await getActiveService()).getBonusSplitDefault(memberId),
    saveBonusSplitDefault: async (memberId, split) => {
        await (await getActiveService()).saveBonusSplitDefault(memberId, split);
        invalidateFinanceCache();
    },
    // Miles Tracker & Goals
    getMilesPools: async () => (await getActiveService()).getMilesPools(),
    addMilesPool: async (input) => {
        const res = await (await getActiveService()).addMilesPool(input);
        invalidateFinanceCache();
        return res;
    },
    updateMilesPool: async (id, updates) => {
        const res = await (
            await getActiveService()
        ).updateMilesPool(id, updates);
        invalidateFinanceCache();
        return res;
    },
    bulkUpdateMilesBalances: async (updates) => {
        const res = await (
            await getActiveService()
        ).bulkUpdateMilesBalances(updates);
        invalidateFinanceCache();
        return res;
    },
    deleteMilesPool: async (id) => {
        await (await getActiveService()).deleteMilesPool(id);
        invalidateFinanceCache();
    },
    getMilesTransfers: async () =>
        (await getActiveService()).getMilesTransfers(),
    logMilesTransfer: async (input) => {
        const res = await (await getActiveService()).logMilesTransfer(input);
        invalidateFinanceCache();
        return res;
    },
    deleteMilesTransfer: async (id) => {
        await (await getActiveService()).deleteMilesTransfer(id);
        invalidateFinanceCache();
    },
    getMilesGoals: async () => (await getActiveService()).getMilesGoals(),
    addMilesGoal: async (input) => {
        const res = await (await getActiveService()).addMilesGoal(input);
        invalidateFinanceCache();
        return res;
    },
    updateMilesGoal: async (id, updates) => {
        const res = await (
            await getActiveService()
        ).updateMilesGoal(id, updates);
        invalidateFinanceCache();
        return res;
    },
    deleteMilesGoal: async (id) => {
        await (await getActiveService()).deleteMilesGoal(id);
        invalidateFinanceCache();
    },
    // Piggy Bank
    getPiggyBanks: async () => (await getActiveService()).getPiggyBanks(),
    createPiggyBank: async (input) => {
        const res = await (await getActiveService()).createPiggyBank(input);
        invalidateFinanceCache();
        return res;
    },
    updatePiggyBank: async (id, updates) => {
        const res = await (
            await getActiveService()
        ).updatePiggyBank(id, updates);
        invalidateFinanceCache();
        return res;
    },
    deletePiggyBank: async (id) => {
        await (await getActiveService()).deletePiggyBank(id);
        invalidateFinanceCache();
    },
    addPiggyCoin: async (input) => {
        const res = await (await getActiveService()).addPiggyCoin(input);
        invalidateFinanceCache();
        return res;
    },
    deletePiggyCoin: async (id) => {
        await (await getActiveService()).deletePiggyCoin(id);
        invalidateFinanceCache();
    },
    smashPiggyBank: async (id, smashedBy) => {
        const res = await (
            await getActiveService()
        ).smashPiggyBank(id, smashedBy);
        invalidateFinanceCache();
        return res;
    },
};

export default financeService;
