/**
 * InboxSheet: sort captured purchases one card at a time inside a mobile
 * bottom sheet / desktop dialog without leaving the current page.
 * Swipe right (or Confirm) saves with the inline form fields, swipe left (or
 * Discard) drops it with Undo. A card bill payment (#426) confirms by marking
 * its statement paid, never as an expense. Household-wide: either partner can sort
 * both inboxes.
 *
 * Keyboard (while open): ← discard, → / Enter confirm, ↑ / [ prev, ↓ / ] next, 1-5 pick chip, z undo.
 */

import { keys } from "../../lib/queryKeys";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    ChevronLeft,
    ChevronRight,
    Inbox,
    Trash2,
    X,
} from "lucide-react";
import { m } from "motion/react";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import { useSettings } from "../../hooks/useSettings";
import { useCategoriesQuery } from "../../hooks/finance/categories";
import { useExpensesQuery } from "../../hooks/finance/expenses";
import { useGoalsQuery } from "../../hooks/finance/goals";
import {
    useCreditCardsQuery,
    useCreditCardStatementsQuery,
} from "../../hooks/finance/cards";
import {
    useCaptureTokensQuery,
    useInboxQuery,
    useMerchantRulesQuery,
    useConfirmCardPaymentMutation,
    useConfirmInboxItemMutation,
    useResolveInboxItemMutation,
} from "../../hooks/finance/inbox";
import {
    matchPaymentCard,
    planStatementPayment,
    type CardMatch,
    type StatementPlan,
} from "../../lib/capture/cardPaymentMatch";
import { extractCardLast4 } from "../../lib/capture/bankParsers";
import type { NewStatementDraft } from "./CardPaymentDetails";
import {
    guessInboxCategory,
    findLikelyDuplicate,
    findPendingInboxDuplicate,
} from "../../lib/capture/guessCategory";
import {
    isLoggableCategory,
    isSpendableCategory,
} from "../../lib/financialFormulas";
import { shiftIsoDate, toSgtDateTime } from "../../lib/capture/sgTime";
import { SUPPORTED_CURRENCIES } from "../../lib/currencyConverter";
import {
    buildExpenseInputFromDraft,
    storeRecentTags,
    type ExpenseFormDraft,
} from "../../lib/expenseFormDraft";
import { inboxItemSgd } from "../../services/inbox/inboxSummary";
import {
    emitInboxEvent,
    InboxSessionTracker,
} from "../../lib/inbox/inboxEvents";
import { getStoredLastSplit } from "../../lib/lastSplit";
import { addMonths, getTodayDateString } from "../../lib/dateUtils";
import { haptics } from "../../lib/haptics";
import { prefersReducedMotion } from "../../lib/motion";
import { AnimatedModal, ModalBody, ModalHeader } from "../ui/AnimatedModal";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Alert } from "../ui/Alert";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { InboxCard, InboxCardSkeleton } from "./InboxCard";
import { useSwipeCard, type SwipeDirection } from "./useSwipeCard";
import type {
    Category,
    CreditCard,
    CreditCardStatement,
    Expense,
    ExpenseFilter,
    InboxItem,
    InboxItemsResult,
    MerchantRule,
    SavingsGoal,
} from "../../types/finance";

const EMPTY_ITEMS: InboxItem[] = [];
const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_EXPENSES: Expense[] = [];
const EMPTY_RULES: MerchantRule[] = [];
const EMPTY_GOALS: SavingsGoal[] = [];
const EMPTY_CARDS: CreditCard[] = [];
const EMPTY_STATEMENTS: CreditCardStatement[] = [];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UNDO_MS = 5000;
const COMMIT_ANIMATION_MS = 160;
const NUDGE_SESSION_KEY = "bb:inbox:swipe-nudge-shown";

type Via = "swipe" | "button" | "batch";

type FailedAction =
    | { message: string; kind: "confirm"; view: ItemView; via: Via }
    | {
          message: string;
          kind: "resolve";
          view: ItemView;
          reason: "discarded" | "duplicate";
      };

interface ItemView {
    item: InboxItem;
    guessId: string | null;
    isRuleMatch: boolean;
    initialShowMoreCategories: boolean;
    draft: ExpenseFormDraft;
    duplicate?: Expense;
    pendingDuplicate?: InboxItem;
    needsRateCheck: boolean;
    canConfirm: boolean;
    amountSgd: number;
    cardPayment?: CardPaymentView;
}

interface CardPaymentView {
    match: CardMatch;
    card: CreditCard | null;
    plan: StatementPlan | null;
    newStatement: NewStatementDraft | null;
}

export interface InboxSheetProps {
    isOpen: boolean;
    onClose: () => void;
}

export function InboxSheet({ isOpen, onClose }: InboxSheetProps) {
    const queryClient = useQueryClient();
    const { openSettings } = useSettings();
    const { me, members } = useLoggedInMember();
    const {
        data,
        isLoading,
        isError: inboxQueryError,
        error: inboxQueryErrorObj,
        refetch: refetchInbox,
    } = useInboxQuery();
    const items = data?.items ?? EMPTY_ITEMS;
    const todayDate = getTodayDateString();
    const recentExpensesFilter = useMemo<ExpenseFilter>(() => {
        const todayMonth = todayDate.slice(0, 7);
        let startMonth = addMonths(todayMonth, -3);
        let endMonth = todayMonth;
        for (const item of items) {
            const sgt = toSgtDateTime(item.captured_at);
            const itemDate = sgt?.date ?? item.captured_at.slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(itemDate)) continue;
            const prevDayMonth = shiftIsoDate(itemDate, -1).slice(0, 7);
            const nextDayMonth = shiftIsoDate(itemDate, 1).slice(0, 7);
            if (prevDayMonth < startMonth) startMonth = prevDayMonth;
            if (nextDayMonth > endMonth) endMonth = nextDayMonth;
        }
        return { startMonth, endMonth };
    }, [todayDate, items]);

    const { data: categoriesData } = useCategoriesQuery();
    const { data: expensesData } = useExpensesQuery(recentExpensesFilter, {
        enabled: isOpen,
    });
    const { data: rulesData } = useMerchantRulesQuery();
    const { data: goalsData } = useGoalsQuery();
    const { data: tokensData } = useCaptureTokensQuery(me?.id);
    const { data: cardsData } = useCreditCardsQuery();
    const { data: statementsData } = useCreditCardStatementsQuery();
    const confirmInboxMutation = useConfirmInboxItemMutation();
    const confirmCardPaymentMutation = useConfirmCardPaymentMutation();
    const resolveInboxMutation = useResolveInboxItemMutation();

    const categories = categoriesData ?? EMPTY_CATEGORIES;
    const expenses = expensesData ?? EMPTY_EXPENSES;
    const rules = rulesData ?? EMPTY_RULES;
    const goals = goalsData ?? EMPTY_GOALS;
    const cards = cardsData ?? EMPTY_CARDS;
    const statements = statementsData ?? EMPTY_STATEMENTS;
    const hasToken = (tokensData?.tokens.length ?? 0) > 0;

    const [drafts, setDrafts] = useState<Record<string, ExpenseFormDraft>>({});
    const [pickedCards, setPickedCards] = useState<Record<string, string>>({});
    const [newStatements, setNewStatements] = useState<
        Record<string, Partial<NewStatementDraft>>
    >({});
    const [activeIndex, setActiveIndex] = useState(0);
    const [error, setError] = useState<FailedAction | null>(null);
    const [undoItem, setUndoItem] = useState<InboxItem | null>(null);
    const [busy, setBusy] = useState(false);
    const [shouldNudge, setShouldNudge] = useState(false);
    const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const tracker = useRef(new InboxSessionTracker());
    const lastSplit = useMemo(() => getStoredLastSplit() ?? false, []);

    const views = useMemo<ItemView[]>(
        () =>
            items.map((item): ItemView => {
                if (item.kind === "card_payment") {
                    return cardPaymentView(
                        item,
                        cards,
                        statements,
                        pickedCards[item.id],
                        newStatements[item.id],
                        todayDate,
                    );
                }
                const guess = guessInboxCategory({
                    merchant: item.merchant,
                    merchantKey: item.merchant_key,
                    rules,
                    recentExpenses: expenses,
                    categories,
                });
                const guessId =
                    guess.categoryId ?? item.suggested_category_id ?? null;
                const guessedCategory = guessId
                    ? categories.find((c) => c.id === guessId)
                    : undefined;
                const initialShowMoreCategories = Boolean(
                    guessedCategory && !isSpendableCategory(guessedCategory),
                );
                const sgt = toSgtDateTime(item.captured_at);
                const defaultDraft: ExpenseFormDraft = {
                    amount: Number(item.amount),
                    currencyCode: item.currency || "SGD",
                    customExchangeRate: undefined,
                    item: item.merchant,
                    categoryId: guessId ?? "",
                    categoryManuallySelected: Boolean(guessId),
                    isGoalSpend: false,
                    selectedGoalId: "",
                    payerId: item.member_id,
                    isShared: guess.isShared ?? lastSplit,
                    splitRatio: 0.5,
                    date: sgt?.date ?? item.captured_at.slice(0, 10),
                    time: sgt?.time ?? "",
                    remarks: "",
                    tags: [],
                };
                const draft = drafts[item.id] ?? defaultDraft;
                const duplicateId = item.likely_duplicate_of;
                const duplicate =
                    (duplicateId &&
                        expenses.find((e) => e.id === duplicateId)) ||
                    findLikelyDuplicate(item, expenses);
                const pendingDuplicate = !duplicate
                    ? findPendingInboxDuplicate(item, items)
                    : undefined;
                const hasKnownRate =
                    draft.currencyCode === "SGD" ||
                    SUPPORTED_CURRENCIES.some(
                        (c) => c.code === draft.currencyCode,
                    ) ||
                    (draft.customExchangeRate !== undefined &&
                        draft.customExchangeRate > 0);
                const hasValidFunding = draft.isGoalSpend
                    ? Boolean(draft.selectedGoalId)
                    : Boolean(draft.categoryId);
                const canConfirm =
                    hasKnownRate &&
                    draft.amount > 0 &&
                    draft.item.trim().length > 0 &&
                    hasValidFunding;
                return {
                    item,
                    guessId,
                    isRuleMatch: guess.confidence === "rule",
                    initialShowMoreCategories,
                    draft,
                    duplicate: duplicate || undefined,
                    pendingDuplicate,
                    needsRateCheck: !hasKnownRate,
                    canConfirm,
                    amountSgd: inboxItemSgd(item),
                };
            }),
        [
            items,
            rules,
            expenses,
            categories,
            drafts,
            lastSplit,
            cards,
            statements,
            pickedCards,
            newStatements,
            todayDate,
        ],
    );

    const clampedIndex =
        views.length > 0 ? Math.min(activeIndex, views.length - 1) : 0;
    const top = views[clampedIndex];
    const hasNextCard = clampedIndex < views.length - 1;
    const matched = useMemo(
        () => views.filter((v) => v.isRuleMatch && v.canConfirm),
        [views],
    );

    const chipCategories = useMemo(() => {
        if (!top) return EMPTY_CATEGORIES;
        const loggable = categories.filter((c) => isLoggableCategory(c));
        const spendable = loggable.filter((c) => isSpendableCategory(c));
        if (top.initialShowMoreCategories) return loggable;
        return spendable.length > 0 ? spendable : loggable;
    }, [top, categories]);

    // Gentle one-time horizontal wiggle on first open when there is a card to sort
    useEffect(() => {
        if (!isOpen || !top || prefersReducedMotion()) {
            setShouldNudge(false);
            return;
        }
        try {
            if (sessionStorage.getItem(NUDGE_SESSION_KEY)) return;
            sessionStorage.setItem(NUDGE_SESSION_KEY, "1");
        } catch {
            // Ignore storage errors; fall through to show once this mount
        }
        setShouldNudge(true);
        const timer = setTimeout(() => setShouldNudge(false), 900);
        return () => clearTimeout(timer);
    }, [isOpen, top]);

    // Close automatically if the capture inbox migration is not applied
    useEffect(() => {
        if (isOpen && !isLoading && data && !data.available) {
            onClose();
        }
    }, [isOpen, isLoading, data, onClose]);

    // Inbox Zero: pending went to 0 while the sheet is open
    useEffect(() => {
        if (isOpen && data?.available) {
            tracker.current.update(items.length, todayDate);
        }
    }, [isOpen, data?.available, items.length, todayDate]);

    useEffect(
        () => () => {
            if (undoTimer.current) clearTimeout(undoTimer.current);
        },
        [],
    );

    const confirmView = useCallback(
        async (view: ItemView, via: Via): Promise<boolean> => {
            if (!view.canConfirm) return false;
            setError(null);
            const payment = view.cardPayment;
            if (payment?.card) {
                haptics.lightTap();
                try {
                    await confirmCardPaymentMutation.mutateAsync({
                        itemId: view.item.id,
                        input: {
                            cardId: payment.card.id,
                            statementId:
                                payment.plan?.kind === "existing"
                                    ? payment.plan.statement.id
                                    : null,
                            newMonth: payment.newStatement?.month ?? null,
                            newDueDate: payment.newStatement?.dueDate ?? null,
                        },
                    });
                    return true;
                } catch (err) {
                    setError({
                        message:
                            err instanceof Error ? err.message : "Try again.",
                        kind: "confirm",
                        view,
                        via,
                    });
                    return false;
                }
            }
            const input = buildExpenseInputFromDraft(
                view.draft,
                view.item.household_id,
            );
            haptics.lightTap();
            try {
                await confirmInboxMutation.mutateAsync({
                    item: view.item,
                    input,
                    via,
                    guessedCategoryId: view.guessId,
                });
                if (view.draft.tags.length > 0) {
                    storeRecentTags(view.draft.tags);
                }
                return true;
            } catch (err) {
                setError({
                    message: err instanceof Error ? err.message : "Try again.",
                    kind: "confirm",
                    view,
                    via,
                });
                return false;
            }
        },
        [confirmInboxMutation, confirmCardPaymentMutation],
    );

    const resolveView = useCallback(
        async (view: ItemView, reason: "discarded" | "duplicate") => {
            setError(null);
            const cachedItems =
                queryClient.getQueryData<InboxItemsResult>(keys.inbox.items)
                    ?.items ?? [];
            const remaining = Math.max(0, cachedItems.length - 1);
            haptics.lightTap();
            try {
                await resolveInboxMutation.mutateAsync({
                    id: view.item.id,
                    reason,
                });
                emitInboxEvent("inbox:item-discarded", {
                    itemId: view.item.id,
                    reason,
                    remaining,
                });
                if (reason === "discarded") {
                    if (undoTimer.current) clearTimeout(undoTimer.current);
                    setUndoItem(view.item);
                    undoTimer.current = setTimeout(
                        () => setUndoItem(null),
                        UNDO_MS,
                    );
                }
            } catch (err) {
                setError({
                    message: err instanceof Error ? err.message : "Try again.",
                    kind: "resolve",
                    view,
                    reason,
                });
            }
        },
        [resolveInboxMutation, queryClient],
    );

    const handleRetry = useCallback(() => {
        if (!error) return;
        if (error.kind === "confirm") void confirmView(error.view, error.via);
        else void resolveView(error.view, error.reason);
    }, [error, confirmView, resolveView]);

    const handleUndo = useCallback(() => {
        if (!undoItem) return;
        const item = undoItem;
        setUndoItem(null);
        if (undoTimer.current) clearTimeout(undoTimer.current);
        resolveInboxMutation.mutate(
            {
                id: item.id,
                reason: "pending",
            },
            {
                onError: () => {
                    setUndoItem(item);
                },
            },
        );
    }, [undoItem, resolveInboxMutation]);

    const handleBatch = useCallback(async () => {
        setBusy(true);
        try {
            for (const view of matched) {
                const ok = await confirmView(view, "batch");
                if (!ok) break;
            }
        } finally {
            setBusy(false);
        }
    }, [matched, confirmView]);

    const patchDraft = useCallback(
        (
            id: string,
            baseDraft: ExpenseFormDraft,
            patch: Partial<ExpenseFormDraft>,
        ) => {
            setDrafts((prev) => ({
                ...prev,
                [id]: { ...(prev[id] ?? baseDraft), ...patch },
            }));
        },
        [],
    );

    const onSwipeCommit = useCallback(
        (direction: SwipeDirection) => {
            if (!top) return;
            const view = top;
            setTimeout(() => {
                if (direction === "right") void confirmView(view, "swipe");
                else void resolveView(view, "discarded");
            }, COMMIT_ANIMATION_MS);
        },
        [top, confirmView, resolveView],
    );

    const swipe = useSwipeCard({
        enabled: isOpen && Boolean(top),
        canConfirm: Boolean(top?.canConfirm),
        onCommit: onSwipeCommit,
    });

    // Desktop keyboard shortcuts while sheet is open
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const el = document.activeElement as HTMLElement | null;
            const tag = el?.tagName.toLowerCase();
            if (
                tag === "input" ||
                tag === "textarea" ||
                tag === "select" ||
                el?.isContentEditable
            )
                return;
            if (document.querySelectorAll('[role="dialog"]').length > 1) return;
            if ((e.key === "z" || e.key === "Z") && undoItem) {
                e.preventDefault();
                void handleUndo();
                return;
            }
            if (!top) return;
            if (e.key === "ArrowLeft") {
                e.preventDefault();
                void resolveView(top, "discarded");
            } else if (
                e.key === "ArrowRight" ||
                (e.key === "Enter" && tag !== "button")
            ) {
                e.preventDefault();
                void confirmView(top, "button");
            } else if (e.key === "ArrowUp" || e.key === "[") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "ArrowDown" || e.key === "]") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(views.length - 1, i + 1));
            } else if (/^[1-5]$/.test(e.key) && !top.cardPayment) {
                const cat = chipCategories[Number(e.key) - 1];
                if (cat) {
                    e.preventDefault();
                    patchDraft(top.item.id, top.draft, {
                        categoryId: cat.id,
                        categoryManuallySelected: true,
                        isGoalSpend: false,
                    });
                }
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [
        isOpen,
        top,
        views.length,
        undoItem,
        chipCategories,
        handleUndo,
        resolveView,
        confirmView,
        patchDraft,
    ]);

    const payerName = (id: string) =>
        members.find((m) => m.id === id)?.display_name;

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-lg"
            isDrawerOnMobile={true}
            ariaLabel="To Sort"
        >
            <ModalHeader
                title={
                    <span className="inline-flex items-center gap-2">
                        <span>To Sort</span>
                        {items.length > 0 && (
                            <Badge variant="butter" size="sm">
                                {items.length} to sort
                            </Badge>
                        )}
                    </span>
                }
                icon={<Inbox className="h-5 w-5" strokeWidth={2.5} />}
                onClose={onClose}
            />
            <ModalBody className="space-y-4">
                {inboxQueryError && (
                    <QueryErrorAlert
                        error={inboxQueryErrorObj}
                        onRetry={() => void refetchInbox()}
                    />
                )}

                {error && (
                    <Alert
                        variant="danger"
                        title="Couldn't save"
                        action={
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={handleRetry}
                            >
                                Retry
                            </Button>
                        }
                        onClose={() => setError(null)}
                    >
                        {error.message}
                    </Alert>
                )}

                {undoItem && (
                    <div role="status">
                        <Alert
                            variant="info"
                            title="Discarded"
                            action={
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => void handleUndo()}
                                >
                                    Undo
                                </Button>
                            }
                        >
                            {undoItem.merchant}
                        </Alert>
                    </div>
                )}

                {isLoading ? (
                    <InboxCardSkeleton />
                ) : inboxQueryError && !data ? null : top ? (
                    <>
                        <div className="flex items-center justify-between gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11"
                                disabled={clampedIndex === 0}
                                onClick={() =>
                                    setActiveIndex((i) => Math.max(0, i - 1))
                                }
                                leftIcon={
                                    <ChevronLeft
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                            >
                                Prev
                            </Button>
                            <span
                                data-testid="inbox-position"
                                className="text-xs font-bold uppercase tracking-wider text-(--text-muted) font-mono-num"
                            >
                                {`${clampedIndex + 1} of ${views.length}`}
                            </span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11"
                                disabled={clampedIndex >= views.length - 1}
                                onClick={() =>
                                    setActiveIndex((i) =>
                                        Math.min(views.length - 1, i + 1),
                                    )
                                }
                                rightIcon={
                                    <ChevronRight
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                            >
                                Next
                            </Button>
                        </div>

                        {/* Swipe card stack with Option A subtle peek rails & first-open nudge */}
                        <div className="relative" data-drag-ignore="true">
                            {/* Underlay peek rails showing swipe directions */}
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-2 inset-x-0 flex items-stretch justify-between overflow-hidden rounded-2xl"
                            >
                                <div className="flex w-1/2 items-center justify-start rounded-l-2xl border-2 border-(--border-ink)/35 bg-(--pastel-mint-light) pl-1.5">
                                    <Check
                                        className="h-3.5 w-3.5 text-(--tone-ok-text)"
                                        strokeWidth={3}
                                    />
                                </div>
                                <div className="flex w-1/2 items-center justify-end rounded-r-2xl border-2 border-(--border-ink)/35 bg-(--pastel-coral-light) pr-1.5">
                                    <X
                                        className="h-3.5 w-3.5 text-(--tone-over-text)"
                                        strokeWidth={3}
                                    />
                                </div>
                            </div>

                            <m.div
                                onPointerDownCapture={() => {
                                    if (shouldNudge) setShouldNudge(false);
                                }}
                                animate={
                                    shouldNudge
                                        ? { x: [0, 14, -10, 4, 0] }
                                        : { x: 0 }
                                }
                                transition={
                                    shouldNudge
                                        ? {
                                              duration: 0.75,
                                              ease: "easeInOut",
                                          }
                                        : { duration: 0.1 }
                                }
                                className="relative mx-2.5"
                            >
                                {hasNextCard && (
                                    <div
                                        aria-hidden="true"
                                        className="absolute inset-x-0 top-1.5 h-full scale-[0.97] rounded-2xl border-2 border-(--border-ink) bg-(--bg-card)"
                                    />
                                )}
                                <InboxCard
                                    key={top.item.id}
                                    item={top.item}
                                    payerName={payerName(top.item.member_id)}
                                    isPartnerItem={
                                        !me || top.item.member_id !== me.id
                                    }
                                    needsRateCheck={top.needsRateCheck}
                                    draft={top.draft}
                                    onDraftChange={(patch) =>
                                        patchDraft(top.item.id, top.draft, patch)
                                    }
                                    allCategories={categories}
                                    initialShowMoreCategories={
                                        top.initialShowMoreCategories
                                    }
                                    members={members}
                                    goals={goals}
                                    duplicate={top.duplicate}
                                    pendingDuplicate={top.pendingDuplicate}
                                    onSameOne={() =>
                                        void resolveView(top, "duplicate")
                                    }
                                    todayDate={todayDate}
                                    cardRef={swipe.cardRef}
                                    confirmTintRef={swipe.confirmTintRef}
                                    discardTintRef={swipe.discardTintRef}
                                    swipeHandlers={swipe.handlers}
                                    cardPayment={
                                        top.cardPayment
                                            ? {
                                                  ...top.cardPayment,
                                                  amount: Number(
                                                      top.item.amount,
                                                  ),
                                                  title:
                                                      top.cardPayment.card
                                                          ?.name ??
                                                      top.item.merchant,
                                                  last4:
                                                      top.cardPayment.card
                                                          ?.last4 ??
                                                      extractCardLast4(
                                                          top.item.card_name,
                                                      ),
                                                  onPickCard: (cardId) =>
                                                      setPickedCards((prev) => ({
                                                          ...prev,
                                                          [top.item.id]: cardId,
                                                      })),
                                                  onNewStatementChange: (
                                                      patch,
                                                  ) =>
                                                      setNewStatements(
                                                          (prev) => ({
                                                              ...prev,
                                                              [top.item.id]: {
                                                                  ...prev[
                                                                      top.item
                                                                          .id
                                                                  ],
                                                                  ...patch,
                                                              },
                                                          }),
                                                      ),
                                              }
                                            : undefined
                                    }
                                />
                            </m.div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                className="min-h-11"
                                onClick={() =>
                                    void resolveView(top, "discarded")
                                }
                                leftIcon={
                                    <span
                                        aria-hidden="true"
                                        className="inline-flex items-center gap-1"
                                    >
                                        <ArrowLeft
                                            className="h-3.5 w-3.5 text-(--text-muted)"
                                            strokeWidth={2.5}
                                        />
                                        <Trash2
                                            className="h-4 w-4"
                                            strokeWidth={2.5}
                                        />
                                    </span>
                                }
                            >
                                Discard
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                className="min-h-11"
                                disabled={!top.canConfirm}
                                onClick={() => void confirmView(top, "button")}
                                leftIcon={
                                    <Check
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                                rightIcon={
                                    <ArrowRight
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                        strokeWidth={2.5}
                                    />
                                }
                            >
                                {top.cardPayment?.plan?.kind === "new"
                                    ? "Create & Pay"
                                    : "Confirm"}
                            </Button>
                        </div>

                        {matched.length >= 2 && (
                            <Button
                                type="button"
                                variant="secondary"
                                className="min-h-11 w-full"
                                isLoading={busy}
                                onClick={() => void handleBatch()}
                            >
                                {`Confirm ${matched.length} Matched`}
                            </Button>
                        )}
                    </>
                ) : hasToken ? (
                    <EmptyStateCard
                        icon={<Check className="h-5 w-5" strokeWidth={2.5} />}
                        title="All Sorted"
                        description="New card purchases land here."
                        action={
                            <Button
                                type="button"
                                variant="primary"
                                onClick={() => {
                                    onClose();
                                    window.dispatchEvent(
                                        new Event("openQuickAdd"),
                                    );
                                }}
                            >
                                Add Expense
                            </Button>
                        }
                    />
                ) : (
                    <EmptyStateCard
                        icon={<Inbox className="h-5 w-5" strokeWidth={2.5} />}
                        title="No Captures"
                        description="Set up Auto Capture to skip typing."
                        action={
                            <Button
                                type="button"
                                variant="primary"
                                onClick={() => {
                                    onClose();
                                    openSettings("auto-capture");
                                }}
                            >
                                Set Up
                            </Button>
                        }
                    />
                )}
            </ModalBody>
        </AnimatedModal>
    );
}

/** A card bill payment's view: its card, statement and whether it can confirm. */
function cardPaymentView(
    item: InboxItem,
    cards: CreditCard[],
    statements: CreditCardStatement[],
    pickedCardId: string | undefined,
    newStatementEdits: Partial<NewStatementDraft> | undefined,
    todayDate: string,
): ItemView {
    const amount = Number(item.amount);
    const match = matchPaymentCard(item, cards);
    const card =
        (pickedCardId && cards.find((c) => c.id === pickedCardId)) ||
        (match.status === "matched" ? match.card : null);
    const plan = card
        ? planStatementPayment(card, statements, amount, todayDate)
        : null;
    const newStatement =
        plan?.kind === "new"
            ? {
                  month: newStatementEdits?.month ?? plan.month,
                  dueDate: newStatementEdits?.dueDate ?? plan.dueDate,
              }
            : null;
    const canConfirm =
        Boolean(card) &&
        item.currency === "SGD" &&
        amount > 0 &&
        (plan?.kind === "existing" ||
            (newStatement !== null &&
                MONTH_RE.test(newStatement.month) &&
                DATE_RE.test(newStatement.dueDate)));
    return {
        item,
        guessId: null,
        isRuleMatch: false,
        initialShowMoreCategories: false,
        // Unused for card payments; kept so ItemView stays one shape.
        draft: {
            amount,
            currencyCode: item.currency || "SGD",
            customExchangeRate: undefined,
            item: item.merchant,
            categoryId: "",
            categoryManuallySelected: false,
            isGoalSpend: false,
            selectedGoalId: "",
            payerId: item.member_id,
            isShared: false,
            splitRatio: 0.5,
            date: item.captured_at.slice(0, 10),
            time: "",
            remarks: "",
            tags: [],
        },
        needsRateCheck: false,
        canConfirm,
        amountSgd: 0,
        cardPayment: { match, card, plan, newStatement },
    };
}

export default InboxSheet;
