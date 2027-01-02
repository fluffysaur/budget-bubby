/**
 * What the Sort Spend sheet shows: each captured item with its draft, what
 * stops it from saving, its likely duplicate, and the shared order of the
 * cards and the list. Pure.
 */

import {
    canSwitchKind,
    findCardOwing,
    findCardPaymentHint,
    rememberedKind,
    type CardPaymentHint,
} from "../capture/cardPaymentHint";
import { extractCardLast4 } from "../capture/bankParsers";
import { filterCategoriesForMember } from "../financialFormulas";
import {
    matchPaymentCard,
    planStatementPayment,
    type CardMatch,
    type StatementPlan,
} from "../capture/cardPaymentMatch";
import {
    findLikelyDuplicate,
    findOtherSideOfPayment,
    findPendingInboxDuplicate,
    guessInboxCategory,
} from "../capture/guessCategory";
import { toSgtDateTime } from "../capture/sgTime";
import { convertToSGD, SUPPORTED_CURRENCIES } from "../currencyConverter";
import type { ExpenseFormDraft } from "../expenseFormDraft";
import { isJointRecurringItem } from "../recurringItems";
import { nearestDueDate, type PayableItem } from "../recurringLinks";
import { rememberedItemId, suggestRecurringItem } from "../recurringMatch";
import type {
    Category,
    CreditCard,
    CreditCardStatement,
    Expense,
    InboxItem,
    InboxItemKind,
    MerchantRule,
    RecurringItem,
} from "../../types/finance";

/** The first thing to fix before an item can be saved. */
export type SortBlocker =
    /** "Paying a card?" is not answered yet. */
    | "kind"
    | "rate"
    | "amount"
    | "name"
    | "category"
    | "currency"
    | "card"
    | "statement";

export interface NewStatementDraft {
    month: string;
    dueDate: string;
}

export interface CardPaymentView {
    match: CardMatch;
    card: CreditCard | null;
    /** `card` is only a guess: it owes exactly this amount. */
    isGuess: boolean;
    last4: string | null;
    plan: StatementPlan | null;
    newStatement: NewStatementDraft | null;
}

/** The other half of a likely duplicate. */
export type DuplicateOf =
    | { kind: "logged"; expense: Expense }
    /** Captured twice: both are still waiting to be sorted. */
    | { kind: "captured"; view: SortView };

export interface SortView {
    item: InboxItem;
    draft: ExpenseFormDraft;
    guessId: string | null;
    blocker: SortBlocker | null;
    duplicate?: DuplicateOf;
    /** Set for a card bill payment (#426), which is never an expense. */
    payment?: CardPaymentView;
    /** Looks like a card bill payment, but only the person knows. */
    hint?: CardPaymentHint;
    /** "Paying a card?" as answered here, whether asked or changed by hand. */
    answered?: InboxItemKind;
    /** The recurring item it pays for, suggested or picked (#508). */
    paysFor?: PayableItem;
    /** "Pays for one of these?", until an item or a category is picked. */
    payOptions?: PayableItem[];
    /** An item was suggested, so saving without one forgets it. */
    wasSuggested?: boolean;
    /** What the draft goes back to when its item is removed. */
    unlinked?: Pick<ExpenseFormDraft, "categoryId" | "isShared">;
}

export type SortGroupId = "duplicates" | "kind" | "needs" | "ready";

export interface SortGroup {
    id: SortGroupId;
    views: SortView[];
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function hasKnownRate(draft: ExpenseFormDraft): boolean {
    return (
        draft.currencyCode === "SGD" ||
        SUPPORTED_CURRENCIES.some((c) => c.code === draft.currencyCode) ||
        (draft.customExchangeRate !== undefined && draft.customExchangeRate > 0)
    );
}

/**
 * Category last: it can be asked for on the card, the rest open the form.
 * Insurance and tax have no category, so a linked item answers it too.
 */
export function purchaseBlocker(
    draft: ExpenseFormDraft,
    isLinked = false,
): SortBlocker | null {
    if (!hasKnownRate(draft)) return "rate";
    if (!(draft.amount > 0)) return "amount";
    if (!draft.item.trim()) return "name";
    const funded = draft.isGoalSpend ? draft.selectedGoalId : draft.categoryId;
    return funded || isLinked ? null : "category";
}

/** What picking a recurring item fills in. Each stays editable. */
export function recurringDraftPatch(
    item: RecurringItem,
    categories: readonly Category[],
    payerId: string,
    canShare: boolean,
): Partial<ExpenseFormDraft> {
    const category = filterCategoriesForMember([...categories], payerId).find(
        (c) => c.id === item.category_id,
    );
    return {
        recurringItemId: item.id,
        isGoalSpend: false,
        isShared: canShare && isJointRecurringItem(item),
        ...(category
            ? { categoryId: category.id, categoryManuallySelected: true }
            : {}),
    };
}

export interface SortViewInput {
    items: readonly InboxItem[];
    categories: readonly Category[];
    rules: readonly MerchantRule[];
    expenses: readonly Expense[];
    cards: CreditCard[];
    statements: CreditCardStatement[];
    drafts: Readonly<Record<string, ExpenseFormDraft>>;
    pickedCards: Readonly<Record<string, string>>;
    /** Spend or card payment, as answered here. */
    kinds: Readonly<Record<string, InboxItemKind>>;
    newStatements: Readonly<Record<string, Partial<NewStatementDraft>>>;
    /** "Keep both" chosen (or undone) here, ahead of the saved answer. */
    dismissed: Readonly<Record<string, boolean>>;
    /** Expenses saved from this sheet: never a duplicate of what is left. */
    savedHere: ReadonlySet<string>;
    /** Personal or Shared when there is no remembered choice. */
    defaultShared: boolean;
    /** False in a one-member household. */
    canShare: boolean;
    /** Empty until spends can be linked to them. */
    recurringItems: readonly RecurringItem[];
    /** Already sorted captures. */
    confirmed: readonly InboxItem[];
    today: string;
}

function defaultDraft(
    item: InboxItem,
    categoryId: string | null,
    isShared: boolean,
): ExpenseFormDraft {
    const sgt = toSgtDateTime(item.captured_at);
    return {
        amount: Number(item.amount),
        currencyCode: item.currency || "SGD",
        customExchangeRate: undefined,
        item: item.merchant,
        categoryId: categoryId ?? "",
        categoryManuallySelected: Boolean(categoryId),
        isGoalSpend: false,
        selectedGoalId: "",
        payerId: item.member_id,
        isShared,
        splitRatio: 0.5,
        date: sgt?.date ?? item.captured_at.slice(0, 10),
        time: sgt?.time ?? "",
        remarks: "",
        tags: [],
    };
}

/**
 * Whether an item is sorted as a spend or a card payment: the answer given
 * here, then the one remembered for this payee, then how it was captured.
 */
export function sortKind(
    item: InboxItem,
    input: Pick<SortViewInput, "kinds" | "rules">,
): InboxItemKind {
    const captured = item.kind ?? "expense";
    if (!canSwitchKind(item)) return captured;
    return (
        input.kinds[item.id] ?? rememberedKind(item, input.rules) ?? captured
    );
}

function billView(item: InboxItem, input: SortViewInput): SortView {
    const amount = Number(item.amount);
    // Captured as a spend, `card_name` is what paid, not what was paid. That
    // stays so once `kind` has been corrected, e.g. after an undo.
    const captured = item.captured_kind ?? item.kind;
    const payee = captured === "card_payment" ? item.card_name : item.merchant;
    const match = matchPaymentCard(
        { card_name: payee, merchant: item.merchant },
        input.cards,
        input.statements,
        input.today,
    );
    const pickedId = input.pickedCards[item.id];
    const picked = input.cards.find((c) => c.id === pickedId);
    const guess =
        match.status === "matched" || picked
            ? null
            : findCardOwing(
                  match.options,
                  input.statements,
                  amount,
                  input.today,
              );
    const card =
        picked ?? guess ?? (match.status === "matched" ? match.card : null);
    const plan = card
        ? planStatementPayment(card, input.statements, amount, input.today)
        : null;
    const edits = input.newStatements[item.id];
    const newStatement =
        plan?.kind === "new"
            ? {
                  month: edits?.month ?? plan.month,
                  dueDate: edits?.dueDate ?? plan.dueDate,
              }
            : null;
    let blocker: SortBlocker | null = null;
    if (item.currency !== "SGD") blocker = "currency";
    else if (!(amount > 0)) blocker = "amount";
    else if (!card) blocker = "card";
    else if (
        newStatement &&
        !(
            MONTH_RE.test(newStatement.month) &&
            DATE_RE.test(newStatement.dueDate)
        )
    )
        blocker = "statement";
    return {
        item,
        draft: defaultDraft(item, null, false),
        guessId: null,
        blocker,
        payment: {
            match,
            card,
            isGuess: Boolean(guess),
            last4: card?.last4 ?? extractCardLast4(payee),
            plan,
            newStatement,
        },
    };
}

function purchaseView(item: InboxItem, input: SortViewInput): SortView {
    // Never suggest what the payer archived, even when a shop is remembered
    const categories = filterCategoriesForMember(
        input.categories,
        item.member_id,
    );
    const isArchived = (id: string) =>
        input.categories.some((c) => c.id === id) &&
        !categories.some((c) => c.id === id);
    const guess = guessInboxCategory({
        merchant: item.merchant,
        merchantKey: item.merchant_key,
        rules: input.rules,
        recentExpenses: input.expenses,
        categories,
    });
    const suggestedId = item.suggested_category_id ?? null;
    const guessId =
        guess.categoryId ??
        (suggestedId && !isArchived(suggestedId) ? suggestedId : null);
    const plain = defaultDraft(
        item,
        guessId,
        guess.isShared ?? input.defaultShared,
    );
    // From the capture, so splitting or editing it doesn't change the answer
    const { match, options } = suggestRecurringItem({
        merchantKey: item.merchant_key,
        amount: convertToSGD(plain.amount, plain.currencyCode).amountInSGD,
        date: plain.date,
        memberId: item.member_id,
        rememberedId: rememberedItemId(
            item.merchant_key,
            input.rules,
            input.confirmed,
            input.recurringItems,
        ),
        items: input.recurringItems,
    });
    const isUnclear = options.length > 0;
    const unlinked = {
        categoryId: isUnclear ? "" : plain.categoryId,
        isShared: plain.isShared,
    };
    const draft = input.drafts[item.id] ?? {
        ...plain,
        ...unlinked,
        categoryManuallySelected: Boolean(unlinked.categoryId),
        ...(match
            ? recurringDraftPatch(
                  match.item,
                  input.categories,
                  plain.payerId,
                  input.canShare,
              )
            : {}),
    };
    const linked =
        draft.recurringItemId && !draft.isGoalSpend
            ? input.recurringItems.find((i) => i.id === draft.recurringItemId)
            : undefined;
    const base: Omit<SortView, "blocker"> = {
        item,
        draft,
        guessId,
        unlinked,
        wasSuggested: Boolean(match),
        ...(linked
            ? {
                  paysFor: {
                      item: linked,
                      dueOn: nearestDueDate(linked, draft.date),
                  },
              }
            : {}),
        ...(isUnclear && !linked && !draft.categoryId && !draft.isGoalSpend
            ? { payOptions: options }
            : {}),
    };
    const hint =
        !canSwitchKind(item) ||
        input.kinds[item.id] ||
        rememberedKind(item, input.rules) === "expense"
            ? null
            : findCardPaymentHint({
                  item,
                  cards: input.cards,
                  statements: input.statements,
                  isKnownShop: guess.confidence !== "none" || Boolean(match),
                  today: input.today,
              });
    if (hint) return { ...base, blocker: "kind", hint };
    return { ...base, blocker: purchaseBlocker(draft, Boolean(linked)) };
}

/** Later capture first; ids settle a tie so the order never flips. */
function isLater(a: InboxItem, b: InboxItem): boolean {
    const byTime =
        new Date(a.captured_at).getTime() - new Date(b.captured_at).getTime();
    return byTime === 0 ? a.id > b.id : byTime > 0;
}

/**
 * Every item as a view, in capture order, with likely duplicates paired.
 * Of a purchase captured twice only the later one carries the pair; its twin
 * is held inside it until the pair is settled. Of the two alerts for one card
 * payment, the one captured as a spend carries it.
 */
export function buildSortViews(input: SortViewInput): SortView[] {
    const views = input.items.map((item) =>
        sortKind(item, input) === "card_payment"
            ? billView(item, input)
            : purchaseView(item, input),
    );
    for (const view of views) view.answered = input.kinds[view.item.id];
    const isDismissed = (item: InboxItem) =>
        input.dismissed[item.id] ?? item.duplicate_dismissed === true;
    const open = input.items.filter((item) => !isDismissed(item));
    const logged = input.expenses.filter((e) => !input.savedHere.has(e.id));
    const held = new Set<string>();

    for (const view of views) {
        const { item } = view;
        if (view.payment || isDismissed(item)) continue;
        const expense =
            (item.likely_duplicate_of &&
                logged.find((e) => e.id === item.likely_duplicate_of)) ||
            findLikelyDuplicate(item, logged);
        if (expense) view.duplicate = { kind: "logged", expense };
    }
    const pair = (view: SortView, twin: SortView) => {
        view.duplicate = { kind: "captured", view: twin };
        held.add(view.item.id);
        held.add(twin.item.id);
    };
    for (const view of views) {
        if (view.duplicate || held.has(view.item.id)) continue;
        if (isDismissed(view.item)) continue;
        const twinItem = findOtherSideOfPayment(
            view.item,
            open.filter((i) => !held.has(i.id)),
        );
        const twin = views.find((v) => v.item.id === twinItem?.id);
        // Whichever came first, "Discard new" must drop the spend
        if (twin && !twin.duplicate) pair(view, twin);
    }
    for (const view of views) {
        // Same amount to two cards is two payments, not one captured twice
        if (view.item.kind === "card_payment") continue;
        if (view.duplicate || held.has(view.item.id)) continue;
        if (isDismissed(view.item)) continue;
        const twinItem = findPendingInboxDuplicate(
            view.item,
            open.filter((i) => !held.has(i.id)),
        );
        const twin = views.find((v) => v.item.id === twinItem?.id);
        if (!twin || twin.duplicate) continue;
        if (isLater(view.item, twin.item)) pair(view, twin);
        else pair(twin, view);
    }
    const twins = new Set(
        views.flatMap((v) =>
            v.duplicate?.kind === "captured" ? [v.duplicate.view.item.id] : [],
        ),
    );
    return views.filter((v) => !twins.has(v.item.id));
}

/** Likely duplicates, "Paying a card?", what needs something, then ready. */
export function groupSortViews(views: readonly SortView[]): SortGroup[] {
    const groups: SortGroup[] = [
        { id: "duplicates", views: views.filter((v) => v.duplicate) },
        {
            id: "kind",
            views: views.filter((v) => !v.duplicate && v.blocker === "kind"),
        },
        {
            id: "needs",
            views: views.filter(
                (v) => !v.duplicate && v.blocker && v.blocker !== "kind",
            ),
        },
        {
            id: "ready",
            views: views.filter((v) => !v.duplicate && !v.blocker),
        },
    ];
    return groups.filter((g) => g.views.length > 0);
}

/** Item ids in card order. A pair's twin comes right after it. */
export function sortOrder(groups: readonly SortGroup[]): string[] {
    return groups.flatMap((g) =>
        g.views.flatMap((v) =>
            v.duplicate?.kind === "captured"
                ? [v.item.id, v.duplicate.view.item.id]
                : [v.item.id],
        ),
    );
}

/**
 * Views in a fixed order, so picking a category doesn't move the card you are
 * on. Items that arrived since go last.
 */
export function orderViews(
    views: readonly SortView[],
    order: readonly string[],
): SortView[] {
    const rank = new Map(order.map((id, i) => [id, i]));
    return [...views].sort(
        (a, b) =>
            (rank.get(a.item.id) ?? order.length) -
            (rank.get(b.item.id) ?? order.length),
    );
}

/** The card after `id` once it is gone: the one that followed, else the first. */
export function cardAfter(
    views: readonly SortView[],
    id: string,
): SortView | undefined {
    const index = views.findIndex((v) => v.item.id === id);
    const next = views[index + 1];
    if (index >= 0 && next) return next;
    return views.find((v) => v.item.id !== id);
}

/**
 * Names used before at this merchant, newest first: what past captures were
 * renamed to, then the merchant itself once the name differs.
 */
export function namesUsedBefore(
    item: Pick<InboxItem, "merchant" | "merchant_key">,
    currentName: string,
    confirmed: readonly InboxItem[],
    expenses: readonly Expense[],
    limit = 3,
): string[] {
    const byId = new Map(expenses.map((e) => [e.id, e.item]));
    const names = new Map<string, string>();
    const add = (name: string | undefined) => {
        const clean = name?.trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (key === currentName.trim().toLowerCase() || names.has(key)) return;
        names.set(key, clean);
    };
    const past = confirmed
        .filter((c) => c.merchant_key === item.merchant_key && c.expense_id)
        .sort((a, b) => b.captured_at.localeCompare(a.captured_at));
    for (const c of past) {
        if (names.size >= limit) break;
        add(byId.get(c.expense_id!));
    }
    add(item.merchant);
    return [...names.values()];
}
