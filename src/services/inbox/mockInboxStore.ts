/**
 * Demo-mode Capture Inbox, kept in localStorage and seeded with three
 * purchases so the triage flow can be tried without Supabase. Tokens can be
 * created here too, but capture itself only works with Supabase.
 */

import type {
    CaptureToken,
    CaptureTokensResult,
    ConfirmCardPaymentInput,
    CreateExpenseInput,
    CreditCardStatement,
    Expense,
    InboxItem,
    InboxItemKind,
    InboxItemsResult,
    InboxItemStatus,
    InboxResolveStatus,
    InboxSummary,
    MerchantRule,
    UpdateExpenseInput,
    UpsertCreditCardStatementInput,
    UpsertMerchantRuleInput,
} from "../../types/finance";
import { generateCaptureToken } from "../../lib/capture/token";
import { normalizeMerchant } from "../../lib/capture/merchant";
import { generateUuid } from "../../lib/uuid";
import type { InboxService } from "./inboxService";
import {
    CaptureTokenLimitError,
    InboxUndoConflictError,
    MAX_ACTIVE_CAPTURE_TOKENS,
} from "./inboxErrors";
import { summarizeInbox } from "./inboxSummary";
import { isPartialPayment } from "../../lib/creditCardPayments";
import { recurringLinkFields } from "../../lib/recurringLinks";
import { paidStatementFields } from "../../lib/capture/cardPaymentMatch";

/** The demo's statements, for confirming card payments. */
export interface MockStatementAccess {
    get(): Promise<CreditCardStatement[]>;
    upsert(input: UpsertCreditCardStatementInput): Promise<CreditCardStatement>;
    remove(id: string): Promise<void>;
}

/** The demo's expenses, for undo and for replacing a logged duplicate. */
export interface MockExpenseAccess {
    get(): Promise<Expense[]>;
    update(id: string, updates: UpdateExpenseInput): Promise<Expense>;
    remove(id: string): Promise<void>;
}

/** What a confirm overwrote (`previous_state` in the database). */
type MockPreviousState =
    /** What the confirm wrote, so undo can tell if it was edited since. */
    | { action: "create"; after: string }
    | { action: "replace"; expense: UpdateExpenseInput }
    | { action: "card_payment"; statement: CreditCardStatement | null };

type MockInboxItem = InboxItem & { previous_state?: MockPreviousState | null };

/** The name, amount, time and category a replace writes. */
function replacedFields(
    e: Expense | CreateExpenseInput,
): Pick<
    UpdateExpenseInput,
    | "item"
    | "amount"
    | "date"
    | "time"
    | "category_id"
    | "original_amount"
    | "original_currency"
    | "exchange_rate"
> {
    return {
        item: e.item,
        amount: e.amount,
        date: e.date,
        time: e.time,
        category_id: e.category_id,
        original_amount: e.original_amount ?? null,
        original_currency: e.original_currency ?? "SGD",
        exchange_rate: e.exchange_rate ?? null,
    };
}

/** Everything a person can edit on an expense, as one comparable value. */
function editableFields(e: Expense): string {
    return JSON.stringify([
        replacedFields(e),
        e.payer_id,
        e.remarks ?? null,
        e.is_shared,
        e.split_ratio ?? null,
        e.partner_category_id ?? null,
        e.goal_id ?? null,
        e.recurring_item_id ?? null,
        e.recurring_due_on ?? null,
        e.tags ?? [],
    ]);
}

export const MOCK_INBOX_STORAGE_KEY = "budget_bubby_mock_inbox_v1";

interface MockTokenRow extends CaptureToken {
    household_id: string;
    token_hash: string;
}

interface MockInboxState {
    items: MockInboxItem[];
    rules: MerchantRule[];
    tokens: MockTokenRow[];
}

const HOUSEHOLD_ID = "hh-00000000-0001";
const MEMBER_A = "mem-00000000-0011";
const MEMBER_B = "mem-00000000-0012";
/** The demo's signed-in member; the partner's captures stay hidden. */
export const MOCK_CURRENT_MEMBER_ID = MEMBER_A;

function seedItem(
    id: string,
    memberId: string,
    merchant: string,
    amount: number,
    currency: string,
    minutesAgo: number,
    card: string,
): InboxItem {
    return {
        id,
        household_id: HOUSEHOLD_ID,
        member_id: memberId,
        source: "wallet",
        merchant,
        merchant_key: normalizeMerchant(merchant),
        amount,
        currency,
        raw_amount: null,
        card_name: card,
        captured_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
        status: "pending",
        suggested_category_id: null,
        likely_duplicate_of: null,
        expense_id: null,
        created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    };
}

function seedState(): MockInboxState {
    return {
        items: [
            seedItem(
                "inbox-demo-1",
                MEMBER_A,
                "Grab Food",
                18.4,
                "SGD",
                45,
                "DBS Altitude",
            ),
            seedItem(
                "inbox-demo-2",
                MEMBER_A,
                "Ntuc Fairprice",
                42.15,
                "SGD",
                180,
                "UOB One",
            ),
            seedItem(
                "inbox-demo-3",
                MEMBER_A,
                "Starbucks",
                7.9,
                "SGD",
                26 * 60,
                "DBS Altitude",
            ),
            // The partner's capture: never shown to the demo's current member
            seedItem(
                "inbox-demo-4",
                MEMBER_B,
                "Cold Storage",
                23.6,
                "SGD",
                90,
                "UOB One",
            ),
        ],
        rules: [],
        tokens: [],
    };
}

function load(): MockInboxState {
    try {
        const raw = window.localStorage.getItem(MOCK_INBOX_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as MockInboxState;
            if (Array.isArray(parsed.items)) return parsed;
        }
    } catch {
        // Fall through to the seed
    }
    return seedState();
}

export class MockInboxStore implements InboxService {
    private state: MockInboxState | null = null;

    constructor(
        private readonly addExpense: (
            input: CreateExpenseInput,
        ) => Promise<Expense>,
        private readonly statements?: MockStatementAccess,
        private readonly expenses?: MockExpenseAccess,
    ) {}

    private get data(): MockInboxState {
        if (!this.state) this.state = load();
        return this.state;
    }

    private persist() {
        try {
            window.localStorage.setItem(
                MOCK_INBOX_STORAGE_KEY,
                JSON.stringify(this.data),
            );
        } catch {
            // Ignore storage errors
        }
    }

    /** Back to the three seeded items (tests and demo reset). */
    public reset(): void {
        this.state = seedState();
        try {
            window.localStorage.removeItem(MOCK_INBOX_STORAGE_KEY);
        } catch {
            // Ignore storage errors
        }
    }

    /** Test/demo helper: replace the inbox contents. */
    public setItems(items: InboxItem[]): void {
        this.data.items = items.map((i) => ({ ...i }));
        this.persist();
    }

    public async getInboxItems(
        status: InboxItemStatus = "pending",
    ): Promise<InboxItemsResult> {
        const items = this.data.items
            .filter(
                (i) =>
                    i.status === status &&
                    i.member_id === MOCK_CURRENT_MEMBER_ID,
            )
            .sort((a, b) => b.captured_at.localeCompare(a.captured_at))
            .map(({ previous_state: _hidden, ...i }) => ({
                duplicate_dismissed: false,
                captured_kind: i.kind ?? "expense",
                ...i,
            }));
        return { available: true, items };
    }

    public async getInboxSummary(memberId?: string): Promise<InboxSummary> {
        return summarizeInbox(
            this.data.items.filter(
                (i) =>
                    i.status === "pending" &&
                    i.member_id === (memberId ?? MOCK_CURRENT_MEMBER_ID),
            ),
        );
    }

    public async confirmInboxItem(
        itemId: string,
        expense: CreateExpenseInput,
    ): Promise<string> {
        const item = this.data.items.find((i) => i.id === itemId);
        if (!item) throw new Error("inbox_item_not_found");
        if (item.status === "confirmed" && item.expense_id)
            return item.expense_id;
        if (item.status !== "pending") throw new Error("inbox_item_resolved");
        // The database refuses this with a check constraint
        if (item.kind === "card_payment") throw new Error("not_an_expense");

        const created = await this.addExpense({
            ...expense,
            payer_id: expense.payer_id || item.member_id,
            item: expense.item || item.merchant,
        });
        item.status = "confirmed";
        item.expense_id = created.id;
        const saved = (await this.expenses?.get())?.find(
            (e) => e.id === created.id,
        );
        item.previous_state = saved
            ? { action: "create", after: editableFields(saved) }
            : null;
        item.resolved_at = new Date().toISOString();
        this.persist();
        return created.id;
    }

    public async confirmCardPayment(
        itemId: string,
        input: ConfirmCardPaymentInput,
    ): Promise<string> {
        const item = this.data.items.find((i) => i.id === itemId);
        if (!item) throw new Error("inbox_item_not_found");
        if (item.kind !== "card_payment") throw new Error("not_a_card_payment");
        if (item.status === "confirmed" && item.statement_id)
            return item.statement_id;
        if (item.status !== "pending") throw new Error("inbox_item_resolved");
        if (!this.statements) throw new Error("statements_unavailable");

        const paidAt = new Date().toISOString();
        let saved: CreditCardStatement;
        let before: CreditCardStatement | null = null;
        if (input.statementId) {
            const existing = (await this.statements.get()).find(
                (s) => s.id === input.statementId && s.card_id === input.cardId,
            );
            if (!existing) throw new Error("statement_not_found");
            if (existing.is_paid && !isPartialPayment(existing))
                throw new Error("statement_already_paid");
            before = { ...existing, card: undefined };
            saved = await this.statements.upsert({
                ...existing,
                card: undefined,
                ...paidStatementFields(existing, item.amount),
                paid_at: paidAt,
            } as UpsertCreditCardStatementInput);
        } else {
            if (!input.newMonth || !input.newDueDate)
                throw new Error("statement_required");
            saved = await this.statements.upsert({
                card_id: input.cardId,
                month: input.newMonth,
                due_date: input.newDueDate,
                statement_amount: item.amount,
                is_paid: true,
                paid_at: paidAt,
                amount_paid: null,
            });
        }

        item.status = "confirmed";
        item.card_id = input.cardId;
        item.statement_id = saved.id;
        item.previous_state = { action: "card_payment", statement: before };
        item.resolved_at = paidAt;
        this.persist();
        return saved.id;
    }

    public async setInboxItemKind(
        itemId: string,
        kind: InboxItemKind,
    ): Promise<void> {
        const item = this.data.items.find((i) => i.id === itemId);
        if (!item || item.status !== "pending") return;
        item.captured_kind ??= item.kind ?? "expense";
        item.kind = kind;
        this.persist();
    }

    public async resolveInboxItem(
        itemId: string,
        status: InboxResolveStatus,
    ): Promise<void> {
        const item = this.data.items.find((i) => i.id === itemId);
        if (!item || item.status === "confirmed") return;
        item.status = status;
        item.resolved_at =
            status === "pending" ? null : new Date().toISOString();
        this.persist();
    }

    public async undoInboxItem(itemId: string): Promise<void> {
        const item = this.data.items.find((i) => i.id === itemId);
        if (!item) throw new Error("inbox_item_not_found");
        if (item.status === "pending") return;

        if (item.status === "confirmed") {
            const previous = item.previous_state;
            if (previous?.action === "card_payment") {
                if (previous.statement) {
                    await this.statements?.upsert({
                        ...previous.statement,
                        paid_at: previous.statement.paid_at ?? null,
                        amount_paid: previous.statement.amount_paid ?? null,
                    } as UpsertCreditCardStatementInput);
                } else if (item.statement_id) {
                    await this.statements?.remove(item.statement_id);
                }
            } else if (previous?.action === "replace" && item.expense_id) {
                await this.expenses?.update(item.expense_id, previous.expense);
            } else if (item.expense_id) {
                const expense = (await this.expenses?.get())?.find(
                    (e) => e.id === item.expense_id,
                );
                const isEdited =
                    expense &&
                    previous?.action === "create" &&
                    editableFields(expense) !== previous.after;
                if (expense?.settled || isEdited)
                    throw new InboxUndoConflictError();
                await this.expenses?.remove(item.expense_id);
            }
        }

        item.status = "pending";
        item.expense_id = null;
        item.card_id = null;
        item.statement_id = null;
        item.previous_state = null;
        item.resolved_at = null;
        this.persist();
    }

    public async replaceLoggedExpense(
        itemId: string,
        expenseId: string,
        input: CreateExpenseInput,
    ): Promise<string> {
        const item = this.data.items.find((i) => i.id === itemId);
        if (!item) throw new Error("inbox_item_not_found");
        if (item.status === "confirmed" && item.expense_id === expenseId)
            return expenseId;
        if (item.status !== "pending") throw new Error("inbox_item_resolved");
        const logged = (await this.expenses?.get())?.find(
            (e) => e.id === expenseId,
        );
        if (!logged) throw new Error("expense_not_found");

        await this.expenses?.update(expenseId, {
            ...replacedFields(input),
            ...(logged.goal_id ? {} : recurringLinkFields(input)),
            category_id: logged.goal_id
                ? logged.category_id
                : (input.category_id ?? logged.category_id),
        });
        item.status = "confirmed";
        item.expense_id = expenseId;
        item.previous_state = {
            action: "replace",
            expense: {
                ...replacedFields(logged),
                recurring_item_id: logged.recurring_item_id ?? null,
                recurring_due_on: logged.recurring_due_on ?? null,
            },
        };
        item.resolved_at = new Date().toISOString();
        this.persist();
        return expenseId;
    }

    public async dismissInboxDuplicate(
        itemIds: string[],
        dismissed: boolean,
    ): Promise<void> {
        for (const item of this.data.items) {
            if (itemIds.includes(item.id)) item.duplicate_dismissed = dismissed;
        }
        this.persist();
    }

    public async getMerchantRules(): Promise<MerchantRule[]> {
        return this.data.rules.map((r) => ({ ...r }));
    }

    public async upsertMerchantRule(
        rule: UpsertMerchantRuleInput,
    ): Promise<MerchantRule> {
        let existing = this.data.rules.find(
            (r) => r.merchant_key === rule.merchant_key,
        );
        if (!existing) {
            existing = {
                id: generateUuid(),
                merchant_key: rule.merchant_key,
                action: "categorise",
                hit_count: 0,
            };
            this.data.rules.push(existing);
        }
        existing.action = rule.action ?? "categorise";
        existing.category_id = rule.category_id ?? null;
        existing.is_shared = rule.is_shared ?? null;
        existing.is_spend = rule.is_spend ?? existing.is_spend;
        if (rule.recurring_item_id !== undefined)
            existing.recurring_item_id = rule.recurring_item_id;
        existing.hit_count += rule.hit_increment ?? 1;
        existing.updated_at = new Date().toISOString();
        this.persist();
        return { ...existing };
    }

    public async deleteMerchantRule(id: string): Promise<void> {
        this.data.rules = this.data.rules.filter((r) => r.id !== id);
        this.persist();
    }

    public async listCaptureTokens(
        memberId?: string,
    ): Promise<CaptureTokensResult> {
        const tokens = this.data.tokens
            .filter(
                (t) => !t.revoked_at && (!memberId || t.member_id === memberId),
            )
            .map((t) => ({
                id: t.id,
                member_id: t.member_id,
                label: t.label,
                token_hint: t.token_hint,
                created_at: t.created_at,
                last_used_at: t.last_used_at ?? null,
                revoked_at: t.revoked_at ?? null,
            }));
        return { available: true, tokens };
    }

    public async createCaptureToken(
        label: string,
        memberId: string = MEMBER_A,
    ): Promise<{ token: string; row: CaptureToken }> {
        const { tokens } = await this.listCaptureTokens(memberId);
        if (tokens.length >= MAX_ACTIVE_CAPTURE_TOKENS)
            throw new CaptureTokenLimitError();
        const generated = await generateCaptureToken();
        const row: MockTokenRow = {
            id: generateUuid(),
            household_id: HOUSEHOLD_ID,
            member_id: memberId,
            label: label.trim().slice(0, 40) || "Phone",
            token_hint: generated.hint,
            // Like the database, only the hash is kept
            token_hash: generated.hash,
            created_at: new Date().toISOString(),
            last_used_at: null,
            revoked_at: null,
        };
        this.data.tokens.push(row);
        this.persist();
        const [publicRow] = (
            await this.listCaptureTokens(memberId)
        ).tokens.filter((t) => t.id === row.id);
        return { token: generated.token, row: publicRow };
    }

    /** Test helper: the stored rows, hashes included. */
    public getStoredTokenRows(): readonly MockTokenRow[] {
        return this.data.tokens;
    }

    public async revokeCaptureToken(id: string): Promise<void> {
        const token = this.data.tokens.find((t) => t.id === id);
        if (token) token.revoked_at = new Date().toISOString();
        this.persist();
    }
}
