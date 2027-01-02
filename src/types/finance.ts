/**
 * Core Financial Domain Types & Data Models for Budget Bubby.
 * Matches Supabase PostgreSQL schema with full Row-Level Security partition support.
 */

/** "household" for the combined view, otherwise a `household_members.id`. */
export type Perspective = "household" | (string & {});

export interface Household {
    id: string;
    name: string;
    currency: string;
    /** IANA timezone (e.g. "Asia/Singapore"). Optional until DB migration runs. */
    timezone?: string;
    /** Investment discount (0-100) for goals due inside the haircut window. Default 20. */
    investment_haircut_pct?: number;
    /** Goals due within this many months get the haircut. Default 24. */
    investment_haircut_months?: number;
    created_at?: string;
}

/** Household-level Roadmap settings that can be edited. */
export type HouseholdSettingsInput = Pick<
    Household,
    "investment_haircut_pct" | "investment_haircut_months"
>;

export interface HouseholdMember {
    id: string;
    household_id: string;
    user_id?: string | null;
    display_name: string;
    email?: string | null;
    role: "owner" | "member";
    avatar_url?: string | null;
    bubby_hatched_at?: string | null;
    /** My Bubby colour: a palette id, "none", or null until they pick. */
    profile_colour?: string | null;
    /**
     * Sort asks about their half of shared spends logged from then on (#514).
     * Missing while the live DB lacks the column.
     */
    shared_sort_since?: string;
    created_at?: string;
}

export type AccountType = "Cash" | "Investment" | "CPF" | "Other";

/** Which CPF account a CPF-type account is. Null means not yet matched. */
export type CpfKind = "OA" | "SA" | "MA";

export interface Account {
    id: string;
    household_id: string;
    owner_id: string;
    name: string;
    type: AccountType;
    balance: number;
    currency: string;
    institution?: string | null;
    is_joint: boolean;
    notes?: string | null;
    /** Set for CPF accounts; null for an unmatched legacy CPF account. */
    cpf_kind?: CpfKind | null;
    /**
     * true: a new account funded from tracked accounts, so the reality check
     * counts its balance from $0. false/null: money not tracked before, so
     * its opening balance isn't savings.
     */
    is_new_account?: boolean | null;
    /** Position within its type group, shared by the household. */
    sort_order?: number | null;
    /** 'YYYY-MM-DD' it was closed; null/undefined while open. Balance is 0. */
    closed_at?: string | null;
    updated_at?: string;
}

export interface CreateAccountInput {
    household_id?: string;
    owner_id: string;
    name: string;
    type: AccountType;
    balance: number;
    currency?: string;
    institution?: string | null;
    is_joint?: boolean;
    notes?: string | null;
    cpf_kind?: CpfKind | null;
    is_new_account?: boolean | null;
}

export interface CloseAccountInput {
    /** Where the money left went; null: spent, or already in another balance. */
    moveTo: string | null;
}

export interface UpdateAccountInput {
    name?: string;
    type?: AccountType;
    institution?: string | null;
    owner_id?: string;
    is_joint?: boolean;
    notes?: string | null;
    cpf_kind?: CpfKind | null;
    is_new_account?: boolean | null;
}

export interface AccountSnapshot {
    id: string;
    account_id: string;
    household_id: string;
    balance: number;
    snapshot_date: string;
}

export type AccountSnapshotUpdate = Partial<
    Pick<AccountSnapshot, "balance" | "snapshot_date">
>;

export interface BaseBudgetProfile {
    id: string;
    household_id: string;
    owner_id: string;
    gross_salary: number;
    cpf_employee_rate: number;
    tithing_enabled: boolean;
    updated_at?: string;
}

export type CategoryGroup = "spendable" | "allocation";

export interface Category {
    id: string;
    household_id: string;
    member_id?: string | null;
    name: string;
    color: string;
    icon: string;
    is_system: boolean;
    group?: CategoryGroup;
    /** When members stopped using it. Read with the category, never saved on it. */
    archives?: CategoryArchive[];
}

/** The months a member doesn't use a category: `from_month` until `restored_month`. */
export interface CategoryArchive {
    category_id: string;
    member_id: string;
    from_month: string; // 'YYYY-MM'
    /** First month it is back. Null while archived. */
    restored_month: string | null;
    /** Its share of the plan (0-1) before, for earlier months without a saved budget. */
    percentage: number;
}

export interface ArchiveCategoryInput {
    category_id: string;
    /** The signed-in member: nobody can archive for someone else. */
    member_id: string;
    /** Where their own recurring items go. Required when they have some here. */
    replacement_category_id?: string | null;
}

export type RestoreCategoryInput = Pick<
    ArchiveCategoryInput,
    "category_id" | "member_id"
>;

/** "Always use Fun for Hobbies": where a member's half goes without asking. */
export interface SharedCategoryRule {
    member_id: string;
    /** The category they don't have. */
    source_category_id: string;
    /** Theirs, used instead. */
    category_id: string;
    updated_at?: string;
}

export type SetSharedCategoryRuleInput = Pick<
    SharedCategoryRule,
    "member_id" | "source_category_id" | "category_id"
>;

export type DeleteSharedCategoryRuleInput = Pick<
    SharedCategoryRule,
    "member_id" | "source_category_id"
>;

export interface SortSharedHalfInput {
    expense_id: string;
    /** The signed-in member, who didn't pay. */
    member_id: string;
    /** One of their categories, or null to leave it unsorted again. */
    category_id: string | null;
}

export interface UnsortedHalvesFilter {
    member_id: string;
    /** Only spends logged from then on. */
    since: string;
    category_ids: string[];
}

export interface CreateCategoryInput {
    household_id?: string;
    member_id?: string | null;
    name: string;
    color?: string;
    icon?: string;
    is_system?: boolean;
    group?: CategoryGroup;
}

export interface UpdateCategoryInput {
    name?: string;
    color?: string;
    icon?: string;
    group?: CategoryGroup;
}

export interface BaseProfileAllocation {
    id: string;
    profile_id: string;
    category_id: string;
    target_percentage: number;
}

export interface MonthlyBudget {
    id: string;
    household_id: string;
    owner_id: string;
    month: string; // 'YYYY-MM'
    gross_salary: number;
    bonus: number;
    cpf_deduction: number;
    taxes_deduction: number;
    insurance_deduction: number;
    after_deductions: number;
    notes?: string | null;
    is_locked: boolean;
    created_at?: string;
}

export interface MonthlyBudgetCategory {
    id: string;
    monthly_budget_id: string;
    category_id: string;
    percentage: number;
    allocated_amount: number;
}

/** One member's stored budget for a month with its category rows (read-only history). */
export interface MonthlyBudgetHistoryRow {
    budget: MonthlyBudget;
    categories: MonthlyBudgetCategory[];
}

export interface MonthlyBudgetCategoryDetail extends MonthlyBudgetCategory {
    category?: Category;
    actualSpent?: number;
    remaining?: number;
    /** Monthly spend from subscription/bill/other recurring items in this category */
    recurringSpent?: number;
    recurringItems?: RecurringItem[];
}

export interface MonthlyBudgetDetail {
    budget: MonthlyBudget;
    categories: MonthlyBudgetCategoryDetail[];
    disposablePool: number;
    totalSpent: number;
    totalRemaining: number;
    spendableAllocated?: number;
    spendableSpent?: number;
    spendableRemaining?: number;
    allocationTotal?: number;
    /** Recurring subscription/bill/other spend with no budget category (counted in totalSpent) */
    uncategorizedRecurringSpent?: number;
    uncategorizedRecurringItems?: RecurringItem[];
    /** Spend meant for Buffer, for a member who has none. In the totals only. */
    spentWithoutBuffer?: number;
    /** Bonuses received this month. Counted as income, kept outside category caps. */
    bonusSummary?: BonusMonthSummary;
    /** Combined budgets only: each member's own categories, before the merge. */
    memberCategories?: MemberCategories[];
}

export interface MemberCategories {
    ownerId: string;
    categories: MonthlyBudgetCategoryDetail[];
}

export interface Expense {
    id: string;
    household_id: string;
    payer_id: string;
    category_id?: string | null;
    partner_category_id?: string | null;
    /**
     * Who set partner_category_id: the member it belongs to, or their
     * remembered choice. Empty when the payer did. Read-only.
     */
    partner_category_origin?: "member" | "rule" | null;
    date: string; // 'YYYY-MM-DD'
    time?: string | null; // 'HH:mm' or 'HH:mm:ss'
    item: string;
    amount: number;
    remarks?: string | null;
    is_shared: boolean;
    split_ratio: number; // 0.0 - 1.0 (partner's share, default 0.50)
    settled: boolean;
    tags?: string[];
    goal_id?: string | null;
    /** The recurring item this spend pays for. Never set with goal_id. */
    recurring_item_id?: string | null;
    /** The due date it pays, 'YYYY-MM-DD'. */
    recurring_due_on?: string | null;
    original_amount?: number | null;
    original_currency?: string | null;
    exchange_rate?: number | null;
    created_at?: string;
}

/** A recorded settle-up: who paid whom, how much, when, and which expenses it covered. */
export interface SettleUp {
    id: string;
    household_id: string;
    payer_id: string;
    payee_id: string;
    amount: number;
    settled_on: string; // 'YYYY-MM-DD'
    expense_ids: string[];
    created_at?: string;
}

/** Direction and amount to record when settling. */
export interface SettleUpRecordInput {
    payerId: string;
    payeeId: string;
    amount: number;
}

export interface SettleUpsResult {
    /** false when the settle_ups table is missing (migration not applied). */
    available: boolean;
    settleUps: SettleUp[];
}

export interface CreateExpenseInput {
    id?: string;
    household_id?: string;
    payer_id: string;
    category_id?: string | null;
    partner_category_id?: string | null;
    date: string;
    time?: string | null;
    item: string;
    amount: number;
    remarks?: string | null;
    is_shared: boolean;
    split_ratio?: number;
    tags?: string[];
    goal_id?: string | null;
    /** The recurring item this spend pays for. Never set with goal_id. */
    recurring_item_id?: string | null;
    /** The due date it pays, 'YYYY-MM-DD'. */
    recurring_due_on?: string | null;
    original_amount?: number | null;
    original_currency?: string | null;
    exchange_rate?: number | null;
}

export interface UpdateExpenseInput {
    payer_id?: string;
    category_id?: string | null;
    partner_category_id?: string | null;
    date?: string;
    time?: string | null;
    item?: string;
    amount?: number;
    remarks?: string | null;
    is_shared?: boolean;
    split_ratio?: number;
    settled?: boolean;
    tags?: string[];
    goal_id?: string | null;
    /** The recurring item this spend pays for. Never set with goal_id. */
    recurring_item_id?: string | null;
    /** The due date it pays, 'YYYY-MM-DD'. */
    recurring_due_on?: string | null;
    original_amount?: number | null;
    original_currency?: string | null;
    exchange_rate?: number | null;
}

export type ExpenseSortField = "date" | "amount" | "category" | "payer";
export type SortDirection = "asc" | "desc";

export interface ExpenseFilter {
    /** @deprecated Legacy single month; use `startMonth` / `endMonth`. */
    month?: string; // 'YYYY-MM'
    /** Inclusive start month in 'YYYY-MM' format. */
    startMonth?: string;
    /** Inclusive end month in 'YYYY-MM' format. */
    endMonth?: string;
    /** Empty or missing means all categories. */
    categoryIds?: string[];
    /** @deprecated Legacy single category; read as `[categoryId]`. */
    categoryId?: string;
    payerId?: string;
    isShared?: boolean;
    settled?: boolean;
    search?: string;
    /** Empty or missing means all tags (OR match). */
    tags?: string[];
    /** @deprecated Legacy single tag; read as `[tag]`. */
    tag?: string;
    goalId?: string;
    sortBy?: ExpenseSortField;
    sortOrder?: SortDirection;
    page?: number;
    pageSize?: number;
}

export interface CreditCard {
    id: string;
    household_id: string;
    owner_id: string;
    name: string;
    bank: string;
    last4?: string | null;
    billing_day: number;
    due_day: number;
    credit_limit?: number | null;
    color: string;
    /** false once closed. */
    is_active: boolean;
    /** 'YYYY-MM-DD' it was closed; null/undefined while open. */
    closed_at?: string | null;
    created_at?: string;
}

export interface CreateCreditCardInput {
    household_id?: string;
    owner_id: string;
    name: string;
    bank: string;
    last4?: string | null;
    billing_day: number;
    due_day: number;
    credit_limit?: number | null;
    color?: string;
}

export interface CreditCardStatement {
    id: string;
    card_id: string;
    household_id: string;
    month: string; // 'YYYY-MM'
    statement_amount: number;
    due_date: string; // 'YYYY-MM-DD'
    is_paid: boolean;
    paid_at?: string | null;
    /** Partial payment amount; null/undefined means the full balance was paid. */
    amount_paid?: number | null;
    notes?: string | null;
    card?: CreditCard;
}

export interface UpsertCreditCardStatementInput {
    id?: string;
    card_id: string;
    household_id?: string;
    month: string;
    statement_amount: number;
    due_date: string;
    is_paid?: boolean;
    paid_at?: string | null;
    amount_paid?: number | null;
    notes?: string | null;
}

export type CheckinType = "expense" | "no_spend";

export interface DailyCheckin {
    id: string;
    household_id: string;
    member_id: string;
    checkin_date: string; // 'YYYY-MM-DD'
    type: CheckinType;
    created_at?: string;
}

export interface MonthlySurplusPoint {
    month: string;
    cap: number;
    /** Spendable expenses + spendable/uncategorized recurring items */
    spent: number;
    /** Recurring portion of `spent` */
    recurringSpent: number;
    goalSpent: number;
    delta: number;
    cumulative: number;
}

export interface CumulativeSurplusSummary {
    /** Banked: sum of completed tracked months only */
    cumulativeSurplus: number;
    /** Completed tracked months, oldest first */
    monthlyHistory: MonthlySurplusPoint[];
    /** Current month (still in progress), when it has a budget row */
    inProgress: MonthlySurplusPoint | null;
}

export interface SpendablePacingResult {
    spendableAllocated: number;
    spendableSpent: number;
    spendableRemaining: number;
    daysInMonth: number;
    dayOfMonth: number;
    daysRemaining: number;
    dynamicDailyPace: number;
    isCurrentMonth: boolean;
    pacingStatus: "safe" | "warning" | "exceeded";
    progressPercent: number;
}

export interface CategoryLimitAlert {
    categoryId: string;
    categoryName: string;
    color: string;
    spent: number;
    allocated: number;
    percentage: number;
    severity: "warning" | "exceeded";
}

export type GoalStatus = "on_track" | "behind" | "achieved";

export interface SavingsGoal {
    id: string;
    household_id: string;
    owner_id?: string | null;
    title: string;
    target_amount: number;
    target_date: string; // 'YYYY-MM-DD'
    emoji: string;
    /** Only "achieved" (Done) is meaningful; other values read as active. */
    status: GoalStatus;
    /** Fund this goal from household CPF OA first, then the pool. */
    use_cpf_oa?: boolean;
    /** Most OA this goal may use; null means no cap. */
    cpf_oa_cap?: number | null;
    /**
     * @deprecated Goal tags are retired. The DB column remains for old rows
     * but the app neither reads nor writes it.
     */
    tags?: string[];
    /** "buffer" is the household emergency buffer: one per household, funded first. */
    goal_type?: GoalType;
    /** Buffer only: target = this many months (1-24) of average spending. */
    buffer_months?: number | null;
    /**
     * Household goals only: each member's share in whole percent, keyed by
     * member id (sums to 100). Null means an even split.
     */
    member_splits?: GoalMemberSplits | null;
    created_at?: string;
}

export type GoalMemberSplits = Record<string, number>;

export type GoalType = "standard" | "buffer";

export interface CreateGoalInput {
    household_id?: string;
    owner_id?: string | null;
    title: string;
    target_amount: number;
    target_date: string;
    emoji?: string;
    use_cpf_oa?: boolean;
    cpf_oa_cap?: number | null;
    goal_type?: GoalType;
    buffer_months?: number | null;
    member_splits?: GoalMemberSplits | null;
}

export type RecurringItemType =
    "insurance" | "tax" | "subscription" | "bill" | "other";
export type RecurringFrequency = "annually" | "monthly";

/** A spend linked to a recurring item. */
export interface RecurringPayment {
    expense_id: string;
    due_on: string | null; // 'YYYY-MM-DD'
    date: string; // 'YYYY-MM-DD'
    amount: number;
}

export interface RecurringItem {
    id: string;
    household_id: string;
    owner_id: string;
    type: RecurringItemType;
    name: string;
    amount: number;
    frequency: RecurringFrequency;
    payment_month?: number | null; // 1 - 12
    start_date?: string | null;
    end_date?: string | null;
    notes?: string | null;
    monthly_amortized_amount: number;
    due_day?: number | null; // 1 - 31, clamped to short months; required for monthly items
    category_id?: string | null; // budget category for subscription/bill/other spend
    /** Paid from CPF OA (e.g. a mortgage): reduces OA growth, not cash savings. */
    paid_from_cpf_oa?: boolean;
    /** Optional linked goal whose target_date drives start_date. */
    goal_id?: string | null;
    /** Months after the linked goal's target_date (0 = at goal date). */
    goal_offset_months?: number | null;
    /** Spends linked to this item. Read with the item, never saved on it. */
    payments?: RecurringPayment[];
    /** Categories it had before. Read with the item, never saved on it. */
    past_categories?: RecurringPastCategory[];
}

/** The category an item had in the months before `before_month` ('YYYY-MM'). */
export interface RecurringPastCategory {
    category_id: string | null;
    before_month: string;
}

export interface CreateRecurringItemInput {
    household_id?: string;
    owner_id: string;
    type: RecurringItemType;
    name: string;
    amount: number;
    frequency: RecurringFrequency;
    payment_month?: number | null; // 1 - 12
    start_date?: string | null;
    end_date?: string | null;
    notes?: string | null;
    due_day?: number | null; // 1 - 31
    category_id?: string | null;
    paid_from_cpf_oa?: boolean;
    goal_id?: string | null;
    goal_offset_months?: number | null;
}

// ---------------------------------------------------------------------------
// Mathematical Calculation Engine Types
// ---------------------------------------------------------------------------

export interface CPFAndNetPayResult {
    cpfDeduction: number;
    takeHomePay: number;
}

export interface CategoryAllocationTarget {
    categoryId: string;
    percentage: number;
}

export interface CategoryAllocation {
    categoryId: string;
    allocatedAmount: number;
}

export interface SettlementSummary {
    netBalance: number;
    debtorId: string | null;
    creditorId: string | null;
    debtorName?: string;
    creditorName?: string;
    settlementText: string;
    member1OwesMember2: number;
    member2OwesMember1: number;
    expenseIds?: string[];
}

export interface HouseholdOverview {
    household: Household;
    members: HouseholdMember[];
    totalAssets: number;
    trueNetWorth: number;
    settlementSummary: SettlementSummary;
    activeGoals: SavingsGoal[];
    upcomingBills: RecurringItem[];
}

export interface BulkBalanceUpdateItem {
    accountId: string;
    balance: number;
    newBalance?: number;
    notes?: string | null;
}

export interface MonthlyBalancePoint {
    month: string; // 'YYYY-MM'
    label: string; // 'Sep 2026'
    cash: number;
    investments: number;
    cpf: number;
    other: number;
    totalAssets: number;
    nonCpfAssets: number;
    cardDebt: number;
    netWorth: number;
    nonCpfNetWorth: number;
    momChange: number;
    momChangePct: number;
}

export interface MonthlyExpenseTrendPoint {
    month: string; // 'YYYY-MM'
    label: string; // 'Sep 2026'
    totalSpent: number;
    recurringSpent: number;
    byCategory: Record<string, number>;
}

export interface CategoryAverageMetric {
    categoryId: string;
    categoryName: string;
    color: string;
    averageMonthly: number;
    currentMonth: number;
}

export interface ExpenseTrendsSummary {
    monthlySeries: MonthlyExpenseTrendPoint[];
    averageMonthlyTotal: number;
    rolling3MonthAvg: number;
    rolling6MonthAvg: number;
    currentMonthTotal: number;
    vsAverageDelta: number;
    categoryAverages: CategoryAverageMetric[];
}

export interface BonusAllocationResult {
    grossBonus: number;
    cpfDeduction: number;
    afterCpf: number;
    allocations: Array<{
        name: string;
        percentage: number;
        amount: number;
        color: string;
    }>;
}

// ---------------------------------------------------------------------------
// Bonus Log
// ---------------------------------------------------------------------------

export type BonusType = "aws" | "performance" | "sign_on" | "other";
export type BonusSplitKey =
    "tithing" | "goals" | "savings" | "investments" | "lifestyle";

/** One bucket of a bonus split. `pct` is a 0-1 fraction. */
export interface BonusSplitShare {
    key: BonusSplitKey;
    pct: number;
    amount?: number;
}

export interface BonusEvent {
    id: string;
    household_id: string;
    recipient_id: string;
    type: BonusType;
    received_on: string; // 'YYYY-MM-DD'
    gross: number;
    cpf: number;
    net: number; // generated in DB; computed in mock
    note?: string | null;
    split: BonusSplitShare[];
    created_by?: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface SaveBonusEventInput {
    id?: string;
    recipient_id: string;
    type: BonusType;
    received_on: string;
    gross: number;
    cpf: number;
    note?: string | null;
    split: BonusSplitShare[];
}

/** A snack in the household's Bubby collection (one per week). */
export interface BubbySnack {
    /** Snack art id, e.g. "fish". */
    id: string;
    /** Monday (YYYY-MM-DD) of the week it was earned, or "onboarding". */
    week: string;
    /** SGT date (YYYY-MM-DD) it was earned. Missing on older snacks. */
    earnedAt?: string;
    /** Ids of the quests that earned it. Missing on older snacks. */
    quests?: string[];
    /** Member whose device awarded it. Missing on older snacks. */
    earnedBy?: string;
}

/** `available: false` while the live DB has no bubby_snacks table yet. */
export interface BubbySnacksResult {
    available: boolean;
    snacks: BubbySnack[];
}

export interface BonusEventsResult {
    available: boolean;
    events: BonusEvent[];
}

export interface BonusMonthSummary {
    gross: number;
    cpf: number;
    net: number;
    count: number;
    source: "events" | "legacy" | "none";
}

export interface NotificationPreferences {
    id?: string;
    household_id: string;
    member_id: string;
    // Master channels
    push_enabled: boolean;
    sound_enabled: boolean;
    haptics_enabled: boolean;
    // Category toggles
    cc_payment_due: boolean;
    cc_missing_statement: boolean;
    streak_and_logging: boolean;
    monthly_balance_updates: boolean;
    partner_shared_spend: boolean;
    budget_limit_alerts: boolean;
    recurring_bills_due: boolean;
    goal_pacing_alerts: boolean;
    monthly_budget_review: boolean;
    /** Nudge after payday while tracked allocations are unfunded. Missing column: on. */
    allocation_funding_alerts?: boolean;
    // Custom thresholds
    /** @deprecated Kept for the deployed frontend; use cc_due_reminder_days. */
    cc_due_days_before: number; // default: 5
    /** Days before a CC due date to remind; 0 = due day. Default [7, 3, 1, 0]. */
    cc_due_reminder_days?: number[];
    budget_warning_pct: number; // default: 80
    settlement_threshold_sgd: number; // default: 200
    // Timing ("HH:MM", Singapore time)
    checkin_time?: string; // default: "18:00"
    quiet_hours_start?: string; // default: "22:00"
    quiet_hours_end?: string; // default: "08:00"
    /** Day of month pay lands, 1-31, clamped to month end. Default 15. */
    payday_day?: number;
    /** Days after payday before the funding nudge, 0-14. Default 3. */
    funding_nudge_offset_days?: number;
    updated_at?: string;
}

export type UpdateNotificationPreferencesInput = Partial<
    Omit<
        NotificationPreferences,
        "id" | "household_id" | "member_id" | "updated_at"
    >
>;

/** Per-member record of a reminder's push, read and dismiss state. */
export interface NotificationLogEntry {
    reminder_key: string;
    type: string;
    sent_at?: string | null;
    read_at?: string | null;
    dismissed_at?: string | null;
    created_at?: string;
}

/** A device's Web Push subscription keys. */
export interface PushSubscriptionInput {
    endpoint: string;
    p256dh: string;
    auth: string;
    user_agent?: string;
}

/** Identifies one reminder when writing to the notification log. */
export interface NotificationLogRef {
    key: string;
    type: string;
}

// ==========================================
// Capture Inbox
// ==========================================

export type InboxItemStatus =
    "pending" | "confirmed" | "discarded" | "duplicate";

/** A captured purchase waiting to be sorted. Never counted as spend. */
export interface InboxItem {
    id: string;
    household_id: string;
    /** Payer: the member whose token captured it. */
    member_id: string;
    source?: string;
    merchant: string;
    merchant_key: string;
    /** In `currency` (the original currency). */
    amount: number;
    currency: string;
    raw_amount?: string | null;
    card_name?: string | null;
    captured_at: string;
    status: InboxItemStatus;
    suggested_category_id?: string | null;
    likely_duplicate_of?: string | null;
    expense_id?: string | null;
    resolved_at?: string | null;
    created_at?: string;
    /** Missing before #426's migration: read as "expense". */
    kind?: InboxItemKind;
    /** Card payments: the card and statement paid, set on confirm. */
    card_id?: string | null;
    statement_id?: string | null;
    /**
     * "Keep both" was chosen, so stop flagging it. Missing before the undo
     * migration (see `canUndoConfirm`).
     */
    duplicate_dismissed?: boolean;
    /**
     * What the alert was read as; `kind` can be corrected. Missing before the
     * switch-kind migration (see `canSwitchKind`).
     */
    captured_kind?: InboxItemKind;
}

/** A credit card bill payment is never spend (#426). */
export type InboxItemKind = "expense" | "card_payment";

/** Confirming a card payment: pay `statementId`, or create the new statement. */
export interface ConfirmCardPaymentInput {
    cardId: string;
    statementId?: string | null;
    newMonth?: string | null;
    newDueDate?: string | null;
}

export interface InboxItemsResult {
    /** False before the capture inbox migration is applied. */
    available: boolean;
    items: InboxItem[];
}

export interface InboxSummary {
    /** False before the capture inbox migration is applied. */
    available: boolean;
    pendingCount: number;
    /** Approximate, from cached FX rates. */
    pendingTotalSgd: number;
    oldestCapturedAt: string | null;
}

export interface CaptureToken {
    id: string;
    member_id: string;
    label: string;
    token_hint: string;
    created_at: string;
    last_used_at?: string | null;
    revoked_at?: string | null;
}

export interface CaptureTokensResult {
    available: boolean;
    tokens: CaptureToken[];
}

export type MerchantRuleAction = "categorise" | "ignore" | "card_payment";

export interface MerchantRule {
    id: string;
    merchant_key: string;
    action: MerchantRuleAction;
    category_id?: string | null;
    is_shared?: boolean | null;
    /** Answered "A spend" to "Paying a card?", so stop asking. */
    is_spend?: boolean;
    /** The recurring item this shop's charges pay for (#508). */
    recurring_item_id?: string | null;
    hit_count: number;
    updated_at?: string;
}

export interface UpsertMerchantRuleInput {
    merchant_key: string;
    action?: MerchantRuleAction;
    category_id?: string | null;
    is_shared?: boolean | null;
    /** Left as it was when not set. */
    is_spend?: boolean;
    /** Left as it was when not set; null forgets it. */
    recurring_item_id?: string | null;
    /** Adds to the stored count. */
    hit_increment?: number;
}

export type InboxResolveStatus = "discarded" | "duplicate" | "pending";

// ==========================================
// Miles Tracker, Award Estimator & Goals
// ==========================================

export type MilesPoolKind = "bank_points" | "airline";

export interface MilesConversionRule {
    airline_code: string;
    points_per_mile: number;
    min_block_points: number;
    step_points: number;
    fee_sgd: number;
    notes?: string;
}

export interface MilesPool {
    id: string;
    household_id: string;
    owner_id: string;
    name: string;
    kind: MilesPoolKind;
    preset_key?: string | null;
    airline_code?: string | null;
    unit_label: string;
    balance: number;
    conversion_rules: MilesConversionRule[];
    never_expires: boolean;
    next_expiry_date?: string | null;
    expiring_points?: number | null;
    notes?: string | null;
    sort_order?: number | null;
    updated_at?: string;
    created_at?: string;
}

export interface CreateMilesPoolInput {
    household_id?: string;
    owner_id: string;
    name: string;
    kind: MilesPoolKind;
    preset_key?: string | null;
    airline_code?: string | null;
    unit_label?: string;
    balance: number;
    conversion_rules?: MilesConversionRule[];
    never_expires?: boolean;
    next_expiry_date?: string | null;
    expiring_points?: number | null;
    notes?: string | null;
    sort_order?: number | null;
}

export type UpdateMilesPoolInput = Partial<
    Omit<CreateMilesPoolInput, "household_id">
>;

export interface BulkMilesBalanceUpdateItem {
    id: string;
    balance: number;
    next_expiry_date?: string | null;
    expiring_points?: number | null;
}

export interface MilesTransfer {
    id: string;
    household_id: string;
    source_pool_id: string;
    target_pool_id?: string | null;
    target_airline: string;
    points_spent: number;
    miles_received: number;
    fee_sgd: number;
    transferred_at: string;
    notes?: string | null;
    created_at?: string;
}

export interface CreateMilesTransferInput {
    household_id?: string;
    source_pool_id: string;
    target_pool_id?: string | null;
    create_target_pool?: boolean;
    target_airline: string;
    points_spent: number;
    miles_received: number;
    fee_sgd: number;
    transferred_at?: string;
    notes?: string | null;
}

export interface MilesGoal {
    id: string;
    household_id: string;
    owner_id?: string | null;
    name: string;
    target_airline: string;
    target_miles: number;
    target_date?: string | null;
    notes?: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface CreateMilesGoalInput {
    household_id?: string;
    owner_id?: string | null;
    name: string;
    target_airline: string;
    target_miles: number;
    target_date?: string | null;
    notes?: string | null;
}

export type UpdateMilesGoalInput = Partial<
    Omit<CreateMilesGoalInput, "household_id">
>;

export interface MilesPoolsResult {
    available: boolean;
    pools: MilesPool[];
}

export interface MilesTransfersResult {
    available: boolean;
    transfers: MilesTransfer[];
}

export interface MilesGoalsResult {
    available: boolean;
    goals: MilesGoal[];
}

// ---------------------------------------------------------------------------
// Piggy Bank
// ---------------------------------------------------------------------------

export interface PiggyBank {
    id: string;
    household_id: string;
    /** Null means shared with the household; otherwise personal to this member. */
    owner_id: string | null;
    name: string;
    target_amount: number;
    smashed_at: string | null;
    smashed_by: string | null;
    created_at: string;
}

export interface PiggyCoin {
    id: string;
    household_id: string;
    piggy_id: string;
    member_id: string | null;
    expense_id?: string | null;
    amount: number;
    note?: string | null;
    created_at: string;
}

export interface PiggyBanksResult {
    piggies: PiggyBank[];
    coins: PiggyCoin[];
    tableUnavailable?: boolean;
}

export interface CreatePiggyBankInput {
    household_id?: string;
    owner_id?: string | null;
    name: string;
    target_amount: number;
}

export interface UpdatePiggyBankInput {
    name?: string;
    target_amount?: number;
}

export interface AddPiggyCoinInput {
    household_id?: string;
    piggy_id: string;
    member_id?: string | null;
    expense_id?: string | null;
    amount: number;
    note?: string | null;
}

export interface SmashPiggyResult {
    piggy: PiggyBank;
    goal: SavingsGoal | null;
}
