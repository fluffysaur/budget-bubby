/**
 * Mock Finance Service for Budget Bubby.
 * In-memory state initialized from mockSeedData.ts with localStorage synchronization.
 * Supports full CRUD for accounts, balances, snapshots, monthly budgets, expenses,
 * shared settlements, savings goals, and recurring items.
 *
 * This class is a thin facade: each domain lives in `./mock/{domain}.ts` and
 * shares one `MockContext` holding the dataset.
 */

import type { FinanceService } from "./financeService";
import { setHouseholdLocale } from "../lib/householdLocale";
import { MockInboxStore } from "./inbox/mockInboxStore";
import { MockContext, loadInitialData, STORAGE_KEY } from "./mock/context";
import { HouseholdStore } from "./mock/household";
import { AccountsStore } from "./mock/accounts";
import { CategoriesStore } from "./mock/categories";
import { BudgetStore } from "./mock/budget";
import { ExpensesStore } from "./mock/expenses";
import { SharedHalvesStore } from "./mock/sharedHalves";
import { SettleUpsStore } from "./mock/settleUps";
import { GoalsStore } from "./mock/goals";
import { RecurringStore } from "./mock/recurring";
import { CardsStore } from "./mock/cards";
import { NotificationsStore } from "./mock/notifications";
import { BubbyStore } from "./mock/bubby";
import { BonusStore } from "./mock/bonus";
import { MilesStore } from "./mock/miles";
import { PiggyStore } from "./mock/piggy";

class MockFinanceServiceImpl implements FinanceService {
    private readonly ctx = new MockContext();

    /** Live dataset. Tests reach in here to seed edge cases. */
    get state() {
        return this.ctx.state;
    }

    private readonly household = new HouseholdStore(this.ctx);
    private readonly accounts = new AccountsStore(this.ctx);
    private readonly categories = new CategoriesStore(this.ctx);
    private readonly budget = new BudgetStore(this.ctx);
    private readonly expenses = new ExpensesStore(this.ctx, () => this);
    private readonly sharedHalves = new SharedHalvesStore(this.ctx);
    private readonly settleUps = new SettleUpsStore(this.ctx);
    private readonly goals = new GoalsStore(this.ctx);
    private readonly recurring = new RecurringStore(this.ctx);
    private readonly cards = new CardsStore(this.ctx);
    private readonly notifications = new NotificationsStore(this.ctx);
    private readonly bubby = new BubbyStore(this.ctx);
    private readonly bonus = new BonusStore(this.ctx);
    private readonly miles = new MilesStore(this.ctx);
    private readonly piggy = new PiggyStore(this.ctx, () => this.goals);

    // Capture Inbox (demo data in ./inbox/mockInboxStore)
    public readonly inbox = new MockInboxStore(
        (input) => this.addExpense(input),
        {
            get: () => this.cards.getCreditCardStatements(),
            upsert: (input) => this.cards.upsertCreditCardStatement(input),
            remove: (id) => this.cards.removeCreditCardStatement(id),
        },
        {
            get: () => this.expenses.getExpenses(),
            update: (id, updates) => this.expenses.updateExpense(id, updates),
            remove: (id) => this.expenses.deleteExpense(id),
        },
    );
    getInboxItems: FinanceService["getInboxItems"] = (status) =>
        this.inbox.getInboxItems(status);
    getInboxSummary: FinanceService["getInboxSummary"] = (memberId) =>
        this.inbox.getInboxSummary(memberId);
    confirmInboxItem: FinanceService["confirmInboxItem"] = (itemId, expense) =>
        this.inbox.confirmInboxItem(itemId, expense);
    confirmCardPayment: FinanceService["confirmCardPayment"] = (
        itemId,
        input,
    ) => this.inbox.confirmCardPayment(itemId, input);
    resolveInboxItem: FinanceService["resolveInboxItem"] = (itemId, status) =>
        this.inbox.resolveInboxItem(itemId, status);
    setInboxItemKind: FinanceService["setInboxItemKind"] = (itemId, kind) =>
        this.inbox.setInboxItemKind(itemId, kind);
    undoInboxItem: FinanceService["undoInboxItem"] = (itemId) =>
        this.inbox.undoInboxItem(itemId);
    replaceLoggedExpense: FinanceService["replaceLoggedExpense"] = (...args) =>
        this.inbox.replaceLoggedExpense(...args);
    dismissInboxDuplicate: FinanceService["dismissInboxDuplicate"] = (
        ...args
    ) => this.inbox.dismissInboxDuplicate(...args);
    getMerchantRules: FinanceService["getMerchantRules"] = () =>
        this.inbox.getMerchantRules();
    upsertMerchantRule: FinanceService["upsertMerchantRule"] = (rule) =>
        this.inbox.upsertMerchantRule(rule);
    deleteMerchantRule: FinanceService["deleteMerchantRule"] = (id) =>
        this.inbox.deleteMerchantRule(id);
    listCaptureTokens: FinanceService["listCaptureTokens"] = (memberId) =>
        this.inbox.listCaptureTokens(memberId);
    createCaptureToken: FinanceService["createCaptureToken"] = (
        label,
        memberId,
    ) => this.inbox.createCaptureToken(label, memberId);
    revokeCaptureToken: FinanceService["revokeCaptureToken"] = (id) =>
        this.inbox.revokeCaptureToken(id);

    /**
     * Resets mock data back to pure initial seed data and updates localStorage.
     */
    public resetData(): void {
        this.ctx.reset();
        this.inbox.reset();
        setHouseholdLocale({
            currency: this.ctx.state.household.currency,
            timezone: this.ctx.state.household.timezone,
        });
    }

    public resetState(): void {
        this.resetData();
    }

    // household
    getHouseholdSettings: FinanceService["getHouseholdSettings"] = (...args) =>
        this.household.getHouseholdSettings(...args);
    updateHouseholdSettings: FinanceService["updateHouseholdSettings"] = (
        ...args
    ) => this.household.updateHouseholdSettings(...args);
    getHouseholdOverview: FinanceService["getHouseholdOverview"] = (...args) =>
        this.household.getHouseholdOverview(...args);
    hatchMemberBubby: FinanceService["hatchMemberBubby"] = (...args) =>
        this.household.hatchMemberBubby(...args);
    setMemberProfileColour: FinanceService["setMemberProfileColour"] = (
        ...args
    ) => this.household.setMemberProfileColour(...args);
    // accounts
    getAccounts: FinanceService["getAccounts"] = (...args) =>
        this.accounts.getAccounts(...args);
    createAccount: FinanceService["createAccount"] = (...args) =>
        this.accounts.createAccount(...args);
    updateAccount: FinanceService["updateAccount"] = (...args) =>
        this.accounts.updateAccount(...args);
    reorderAccounts: FinanceService["reorderAccounts"] = (...args) =>
        this.accounts.reorderAccounts(...args);
    deleteAccount: FinanceService["deleteAccount"] = (...args) =>
        this.accounts.deleteAccount(...args);
    supportsClosing: FinanceService["supportsClosing"] = async () => true;
    closeAccount: FinanceService["closeAccount"] = (...args) =>
        this.accounts.closeAccount(...args);
    reopenAccount: FinanceService["reopenAccount"] = (...args) =>
        this.accounts.reopenAccount(...args);
    updateAccountBalance: FinanceService["updateAccountBalance"] = (...args) =>
        this.accounts.updateAccountBalance(...args);
    bulkUpdateAccountBalances: FinanceService["bulkUpdateAccountBalances"] = (
        ...args
    ) => this.accounts.bulkUpdateAccountBalances(...args);
    updateAccountSnapshot: FinanceService["updateAccountSnapshot"] = (
        ...args
    ) => this.accounts.updateAccountSnapshot(...args);
    deleteAccountSnapshot: FinanceService["deleteAccountSnapshot"] = (
        ...args
    ) => this.accounts.deleteAccountSnapshot(...args);
    getAccountSnapshots: FinanceService["getAccountSnapshots"] = (...args) =>
        this.accounts.getAccountSnapshots(...args);
    getAllAccountSnapshots: FinanceService["getAllAccountSnapshots"] = (
        ...args
    ) => this.accounts.getAllAccountSnapshots(...args);
    // categories
    getCategories: FinanceService["getCategories"] = (...args) =>
        this.categories.getCategories(...args);
    addCategory: FinanceService["addCategory"] = (...args) =>
        this.categories.addCategory(...args);
    updateCategory: FinanceService["updateCategory"] = (...args) =>
        this.categories.updateCategory(...args);
    deleteCategory: FinanceService["deleteCategory"] = (...args) =>
        this.categories.deleteCategory(...args);
    getUnusedCategoryIds: FinanceService["getUnusedCategoryIds"] = () =>
        this.categories.getUnusedCategoryIds();
    supportsCategoryArchives: FinanceService["supportsCategoryArchives"] =
        async () => true;
    archiveCategory: FinanceService["archiveCategory"] = (...args) =>
        this.categories.archiveCategory(...args);
    restoreCategory: FinanceService["restoreCategory"] = (...args) =>
        this.categories.restoreCategory(...args);
    seedDefaultCategories: FinanceService["seedDefaultCategories"] = (
        ...args
    ) => this.categories.seedDefaultCategories(...args);
    // budget
    getBaseProfiles: FinanceService["getBaseProfiles"] = (...args) =>
        this.budget.getBaseProfiles(...args);
    getBaseAllocations: FinanceService["getBaseAllocations"] = (...args) =>
        this.budget.getBaseAllocations(...args);
    updateBaseProfile: FinanceService["updateBaseProfile"] = (...args) =>
        this.budget.updateBaseProfile(...args);
    getMonthlyBudgetHistory: FinanceService["getMonthlyBudgetHistory"] = (
        ...args
    ) => this.budget.getMonthlyBudgetHistory(...args);
    getMonthlyBudget: FinanceService["getMonthlyBudget"] = (...args) =>
        this.budget.getMonthlyBudget(...args);
    updateMonthlyBudget: FinanceService["updateMonthlyBudget"] = (...args) =>
        this.budget.updateMonthlyBudget(...args);
    // expenses
    getExpenses: FinanceService["getExpenses"] = (...args) =>
        this.expenses.getExpenses(...args);
    addExpense: FinanceService["addExpense"] = (...args) =>
        this.expenses.addExpense(...args);
    updateExpense: FinanceService["updateExpense"] = (...args) =>
        this.expenses.updateExpense(...args);
    bulkAddExpenses: FinanceService["bulkAddExpenses"] = (...args) =>
        this.expenses.bulkAddExpenses(...args);
    deleteExpense: FinanceService["deleteExpense"] = (...args) =>
        this.expenses.deleteExpense(...args);
    // sharedHalves
    getUnsortedHalves: FinanceService["getUnsortedHalves"] = (...args) =>
        this.sharedHalves.getUnsortedHalves(...args);
    sortSharedHalf: FinanceService["sortSharedHalf"] = (...args) =>
        this.sharedHalves.sortSharedHalf(...args);
    getSharedCategoryRules: FinanceService["getSharedCategoryRules"] = (
        ...args
    ) => this.sharedHalves.getSharedCategoryRules(...args);
    setSharedCategoryRule: FinanceService["setSharedCategoryRule"] = (
        ...args
    ) => this.sharedHalves.setSharedCategoryRule(...args);
    deleteSharedCategoryRule: FinanceService["deleteSharedCategoryRule"] = (
        ...args
    ) => this.sharedHalves.deleteSharedCategoryRule(...args);
    // settleUps
    settleSharedExpenses: FinanceService["settleSharedExpenses"] = (...args) =>
        this.settleUps.settleSharedExpenses(...args);
    getSettleUps: FinanceService["getSettleUps"] = (...args) =>
        this.settleUps.getSettleUps(...args);
    // goals
    getGoals: FinanceService["getGoals"] = (...args) =>
        this.goals.getGoals(...args);
    getGoal: FinanceService["getGoal"] = (...args) =>
        this.goals.getGoal(...args);
    addGoal: FinanceService["addGoal"] = (...args) =>
        this.goals.addGoal(...args);
    updateGoal: FinanceService["updateGoal"] = (...args) =>
        this.goals.updateGoal(...args);
    // recurring
    getRecurringItems: FinanceService["getRecurringItems"] = (...args) =>
        this.recurring.getRecurringItems(...args);
    supportsSpendLinks: FinanceService["supportsSpendLinks"] = async () => true;
    addRecurringItem: FinanceService["addRecurringItem"] = (...args) =>
        this.recurring.addRecurringItem(...args);
    updateRecurringItem: FinanceService["updateRecurringItem"] = (...args) =>
        this.recurring.updateRecurringItem(...args);
    deleteRecurringItem: FinanceService["deleteRecurringItem"] = (...args) =>
        this.recurring.deleteRecurringItem(...args);
    // cards
    getCreditCards: FinanceService["getCreditCards"] = (...args) =>
        this.cards.getCreditCards(...args);
    addCreditCard: FinanceService["addCreditCard"] = (...args) =>
        this.cards.addCreditCard(...args);
    updateCreditCard: FinanceService["updateCreditCard"] = (...args) =>
        this.cards.updateCreditCard(...args);
    deleteCreditCard: FinanceService["deleteCreditCard"] = (...args) =>
        this.cards.deleteCreditCard(...args);
    closeCreditCard: FinanceService["closeCreditCard"] = (...args) =>
        this.cards.closeCreditCard(...args);
    reopenCreditCard: FinanceService["reopenCreditCard"] = (...args) =>
        this.cards.reopenCreditCard(...args);
    getCreditCardStatements: FinanceService["getCreditCardStatements"] = (
        ...args
    ) => this.cards.getCreditCardStatements(...args);
    upsertCreditCardStatement: FinanceService["upsertCreditCardStatement"] = (
        ...args
    ) => this.cards.upsertCreditCardStatement(...args);
    // bubby
    getBubbySnacks: FinanceService["getBubbySnacks"] = (...args) =>
        this.bubby.getBubbySnacks(...args);
    addBubbySnacks: FinanceService["addBubbySnacks"] = (...args) =>
        this.bubby.addBubbySnacks(...args);
    // notifications
    getDailyCheckins: FinanceService["getDailyCheckins"] = (...args) =>
        this.notifications.getDailyCheckins(...args);
    recordDailyCheckin: FinanceService["recordDailyCheckin"] = (...args) =>
        this.notifications.recordDailyCheckin(...args);
    getNotificationPreferences: FinanceService["getNotificationPreferences"] = (
        ...args
    ) => this.notifications.getNotificationPreferences(...args);
    updateNotificationPreferences: FinanceService["updateNotificationPreferences"] =
        (...args) => this.notifications.updateNotificationPreferences(...args);
    getNotificationLog: FinanceService["getNotificationLog"] = (...args) =>
        this.notifications.getNotificationLog(...args);
    claimNotificationSend: FinanceService["claimNotificationSend"] = (
        ...args
    ) => this.notifications.claimNotificationSend(...args);
    markNotificationsRead: FinanceService["markNotificationsRead"] = (
        ...args
    ) => this.notifications.markNotificationsRead(...args);
    dismissNotification: FinanceService["dismissNotification"] = (...args) =>
        this.notifications.dismissNotification(...args);
    savePushSubscription: FinanceService["savePushSubscription"] = (...args) =>
        this.notifications.savePushSubscription(...args);
    deletePushSubscription: FinanceService["deletePushSubscription"] = (
        ...args
    ) => this.notifications.deletePushSubscription(...args);
    // bonus
    getBonusEvents: FinanceService["getBonusEvents"] = (...args) =>
        this.bonus.getBonusEvents(...args);
    saveBonusEvent: FinanceService["saveBonusEvent"] = (...args) =>
        this.bonus.saveBonusEvent(...args);
    deleteBonusEvent: FinanceService["deleteBonusEvent"] = (...args) =>
        this.bonus.deleteBonusEvent(...args);
    getBonusSplitDefault: FinanceService["getBonusSplitDefault"] = (...args) =>
        this.bonus.getBonusSplitDefault(...args);
    saveBonusSplitDefault: FinanceService["saveBonusSplitDefault"] = (
        ...args
    ) => this.bonus.saveBonusSplitDefault(...args);
    // miles
    getMilesPools: FinanceService["getMilesPools"] = (...args) =>
        this.miles.getMilesPools(...args);
    addMilesPool: FinanceService["addMilesPool"] = (...args) =>
        this.miles.addMilesPool(...args);
    updateMilesPool: FinanceService["updateMilesPool"] = (...args) =>
        this.miles.updateMilesPool(...args);
    bulkUpdateMilesBalances: FinanceService["bulkUpdateMilesBalances"] = (
        ...args
    ) => this.miles.bulkUpdateMilesBalances(...args);
    deleteMilesPool: FinanceService["deleteMilesPool"] = (...args) =>
        this.miles.deleteMilesPool(...args);
    getMilesTransfers: FinanceService["getMilesTransfers"] = (...args) =>
        this.miles.getMilesTransfers(...args);
    logMilesTransfer: FinanceService["logMilesTransfer"] = (...args) =>
        this.miles.logMilesTransfer(...args);
    deleteMilesTransfer: FinanceService["deleteMilesTransfer"] = (...args) =>
        this.miles.deleteMilesTransfer(...args);
    getMilesGoals: FinanceService["getMilesGoals"] = (...args) =>
        this.miles.getMilesGoals(...args);
    addMilesGoal: FinanceService["addMilesGoal"] = (...args) =>
        this.miles.addMilesGoal(...args);
    updateMilesGoal: FinanceService["updateMilesGoal"] = (...args) =>
        this.miles.updateMilesGoal(...args);
    deleteMilesGoal: FinanceService["deleteMilesGoal"] = (...args) =>
        this.miles.deleteMilesGoal(...args);
    // piggy
    getPiggyBanks: FinanceService["getPiggyBanks"] = (...args) =>
        this.piggy.getPiggyBanks(...args);
    createPiggyBank: FinanceService["createPiggyBank"] = (...args) =>
        this.piggy.createPiggyBank(...args);
    updatePiggyBank: FinanceService["updatePiggyBank"] = (...args) =>
        this.piggy.updatePiggyBank(...args);
    deletePiggyBank: FinanceService["deletePiggyBank"] = (...args) =>
        this.piggy.deletePiggyBank(...args);
    addPiggyCoin: FinanceService["addPiggyCoin"] = (...args) =>
        this.piggy.addPiggyCoin(...args);
    deletePiggyCoin: FinanceService["deletePiggyCoin"] = (...args) =>
        this.piggy.deletePiggyCoin(...args);
    smashPiggyBank: FinanceService["smashPiggyBank"] = (...args) =>
        this.piggy.smashPiggyBank(...args);
}

export const mockFinanceService = new MockFinanceServiceImpl();

// Expose the demo store for Playwright specs running against `vite preview`
// (where raw `/src/...` dynamic imports don't exist).
if (typeof window !== "undefined") {
    (
        window as unknown as {
            __bbMockFinanceService?: MockFinanceServiceImpl;
        }
    ).__bbMockFinanceService = mockFinanceService;
    (
        window as unknown as {
            __bbMockStore?: {
                loadInitialData: typeof loadInitialData;
                STORAGE_KEY: string;
            };
        }
    ).__bbMockStore = { loadInitialData, STORAGE_KEY };
}
