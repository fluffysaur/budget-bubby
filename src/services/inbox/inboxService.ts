import type {
    CaptureToken,
    CaptureTokensResult,
    ConfirmCardPaymentInput,
    CreateExpenseInput,
    InboxItemKind,
    InboxItemsResult,
    InboxItemStatus,
    InboxResolveStatus,
    InboxSummary,
    MerchantRule,
    UpsertMerchantRuleInput,
} from "../../types/finance";

/**
 * Capture Inbox reads and writes. Part of FinanceService.
 *
 * Before the migration is applied, reads report `available: false` and
 * writes throw InboxUnavailableError.
 */
export interface InboxService {
    /** Household-wide: both partners' items. */
    getInboxItems(status?: InboxItemStatus): Promise<InboxItemsResult>;
    /** Pending summary, for one member or (no id) the household. */
    getInboxSummary(memberId?: string): Promise<InboxSummary>;
    /** Saves the expense, resolves the item and checks in. Idempotent. Returns the expense id. */
    confirmInboxItem(
        itemId: string,
        expense: CreateExpenseInput,
    ): Promise<string>;
    /**
     * Marks a statement paid or part-paid and resolves the item. Never
     * creates an expense. Idempotent. Returns the statement id.
     */
    confirmCardPayment(
        itemId: string,
        input: ConfirmCardPaymentInput,
    ): Promise<string>;
    /** Corrects a pending item: a spend that is a card payment, or back. */
    setInboxItemKind(itemId: string, kind: InboxItemKind): Promise<void>;
    /** `pending` undoes a discard. */
    resolveInboxItem(itemId: string, status: InboxResolveStatus): Promise<void>;
    /**
     * Reverses a confirm: deletes the expense it created, or restores the
     * expense or statement it changed. Keeps the check-in and merchant rule.
     */
    undoInboxItem(itemId: string): Promise<void>;
    /**
     * "Keep new": writes the capture's name, amount, time and category onto an
     * expense that is already logged. Its notes, tags, split and settled
     * status stay. Returns the expense id.
     */
    replaceLoggedExpense(
        itemId: string,
        expenseId: string,
        expense: CreateExpenseInput,
    ): Promise<string>;
    /** "Keep both" (true), or flag them again (false). */
    dismissInboxDuplicate(itemIds: string[], dismissed: boolean): Promise<void>;
    getMerchantRules(): Promise<MerchantRule[]>;
    upsertMerchantRule(rule: UpsertMerchantRuleInput): Promise<MerchantRule>;
    deleteMerchantRule(id: string): Promise<void>;
    /** The signed-in member's active tokens. */
    listCaptureTokens(memberId?: string): Promise<CaptureTokensResult>;
    /** Returns the plaintext once; only its hash is stored. */
    createCaptureToken(
        label: string,
        memberId?: string,
    ): Promise<{ token: string; row: CaptureToken }>;
    revokeCaptureToken(id: string): Promise<void>;
}
