/**
 * One visit to Sort Spend: the deck, the list, and everything that happens
 * when a card is saved, discarded, compared or undone. Mounted while the sheet
 * is open, so the undo history and progress end when it closes.
 */

import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type Dispatch,
    type SetStateAction,
} from "react";
import { m } from "motion/react";
import { GalleryHorizontal, Inbox, List } from "lucide-react";
import { useOptionalBubby } from "../../context/BubbyContext";
import {
    useAddRecurringItemMutation,
    useUpdateRecurringItemMutation,
} from "../../hooks/finance/budget";
import {
    canUndoConfirm,
    useConfirmCardPaymentMutation,
    useConfirmInboxItemMutation,
    useDismissDuplicateMutation,
    useReplaceLoggedExpenseMutation,
    useResolveInboxItemMutation,
    useUndoInboxConfirmMutation,
} from "../../hooks/finance/inbox";
import {
    canRememberKind,
    canSwitchKind,
} from "../../lib/capture/cardPaymentHint";
import { topCategoriesForMember } from "../../lib/capture/guessCategory";
import { guessCategoryId } from "../../lib/categoryGuess";
import { getTodayDateString } from "../../lib/dateUtils";
import {
    buildExpenseInputFromDraft,
    storeRecentTags,
    type ExpenseFormDraft,
} from "../../lib/expenseFormDraft";
import {
    filterCategoriesForMember,
    isGuessableCategory,
} from "../../lib/financialFormulas";
import { feedback } from "../../lib/delight/feedback";
import { haptics } from "../../lib/haptics";
import { emitAppEvent } from "../../lib/appEvents";
import {
    emitInboxEvent,
    InboxSessionTracker,
} from "../../lib/inbox/inboxEvents";
import {
    buildSortViews,
    groupSortViews,
    namesUsedBefore,
    orderViews,
    recurringDraftPatch,
    type NewStatementDraft,
    type SortView,
    hasKnownRate,
} from "../../lib/inbox/sortViews";
import {
    buildQueue,
    entryAfter,
    settleOrder,
    type QueueEntry,
} from "../../lib/inbox/sortQueue";
import { getHalfChoices, isHalfGone } from "../../lib/inbox/yourHalf";
import {
    NO_SPLIT,
    applySplit,
    withSplitNote,
    type SplitState,
} from "../../lib/inbox/splitShare";
import type { SwipeDirection } from "../../lib/inbox/swipeDecision";
import { getStoredLastSplit } from "../../lib/lastSplit";
import { prefersReducedMotion } from "../../lib/motion";
import { convertToSGD } from "../../lib/currencyConverter";
import { payableItems } from "../../lib/recurringLinks";
import { changedPrice } from "../../lib/recurringMatch";
import { showsLatestPrice } from "../../lib/recurringPaid";
import { generateUuid } from "../../lib/uuid";
import { InboxUndoConflictError } from "../../services/inbox/inboxErrors";
import type {
    Category,
    CreditCard,
    CreditCardStatement,
    Expense,
    HouseholdMember,
    InboxItem,
    InboxItemKind,
    MerchantRule,
    RecurringItem,
    SavingsGoal,
} from "../../types/finance";
import { Bubby } from "../bubby/Bubby";
import { PaysForField } from "../expenses/PaysForField";
import { PaysForSheet } from "../expenses/PaysForSheet";
import {
    AddRecurringModal,
    type AddRecurringModalProps,
} from "../recurring/AddRecurringModal";
import { ModalBody, ModalHeader } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import type { KeepSide } from "./DuplicateTickets";
import { HalfCard, HalfTurn } from "./HalfCard";
import { HalfList } from "./HalfList";
import { SortCard } from "./SortCard";
import {
    SortDeck,
    type DeckCard,
    type SortDeckHandle,
    type SortVia,
} from "./SortDeck";
import { CategoryPicker, EditAllDialog, SplitDialog } from "./SortDialogs";
import { SortFaceOff } from "./SortFaceOff";
import { SortList } from "./SortList";
import { formatCaptured } from "./SortParts";
import { SortToast, type SortToastMessage } from "./SortToast";
import { useSortHalves, type HalfSort } from "./useSortHalves";

/** A failed save brings its card back, so the general error toast stays away. */
const SHOWS_OWN_ERRORS = { quiet: true };

export interface SortSources {
    items: InboxItem[];
    /** Shared spends waiting for your category. */
    halves: Expense[];
    today: string;
    members: HouseholdMember[];
    categories: Category[];
    expenses: Expense[];
    rules: MerchantRule[];
    goals: SavingsGoal[];
    cards: CreditCard[];
    statements: CreditCardStatement[];
    /** Empty until spends can be linked to them. */
    recurringItems: RecurringItem[];
    canLinkRecurring: boolean;
    /** Already sorted captures, for names and items used before. */
    confirmed: InboxItem[];
    hasToken: boolean;
}

/** Edits to items that aren't sorted yet, by item id. */
export interface SortEdits {
    drafts: Record<string, ExpenseFormDraft>;
    splits: Record<string, SplitState>;
    pickedCards: Record<string, string>;
    /** "Paying a card?", as answered. */
    kinds: Record<string, InboxItemKind>;
    newStatements: Record<string, Partial<NewStatementDraft>>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const EMPTY_SORT_EDITS: SortEdits = {
    drafts: {},
    splits: {},
    pickedCards: {},
    kinds: {},
    newStatements: {},
};

/** One finished choice, newest last. */
interface Done {
    key: number;
    kind: "saved" | "discarded" | "kept" | "half";
    items: InboxItem[];
    /** The way the card left, and comes back. */
    direction: SwipeDirection;
    /** Null when it can't be reversed (before the undo migration). */
    undo: "discard" | "confirm" | "dismiss" | "half" | null;
    /** The card to show again after an undo. */
    focusId: string;
    /** Cached copies of the expense it created. */
    expenseId?: string;
    half?: HalfSort;
    /** Other halves "Always" sorted along with it. */
    alsoSorted?: number;
}

/** What Retry repeats on a card that came back. */
interface Failure {
    title: string;
    message: string;
    direction: SwipeDirection;
}

const TOAST_MS = 5000;
const SHORT_TOAST_MS = 2500;
/** Time to read both prices. */
const PRICE_TOAST_MS = 8000;
/** Lets the picked category show before the card leaves. */
const AFTER_PICK_MS = 160;
const CHIP_COUNT = 3;
const MAX_SEGMENTS = 20;
const NUDGE_SESSION_KEY = "bb:inbox:swipe-nudge-shown";

function without<T>(record: Record<string, T>, ids: string[]) {
    if (!ids.some((id) => id in record)) return record;
    return Object.fromEntries(
        Object.entries(record).filter(([id]) => !ids.includes(id)),
    ) as Record<string, T>;
}

/** One gentle wiggle the first time the deck is seen in a browser session. */
function takeNudge(): boolean {
    if (prefersReducedMotion()) return false;
    try {
        if (sessionStorage.getItem(NUDGE_SESSION_KEY)) return false;
        sessionStorage.setItem(NUDGE_SESSION_KEY, "1");
    } catch {
        // Storage unavailable: show it for this visit
    }
    return true;
}

export interface SortSessionProps {
    isOpen: boolean;
    /** Whether the sheet is still open, for a save that fails later. */
    isShowing: () => boolean;
    sources: SortSources;
    edits: SortEdits;
    onEdits: Dispatch<SetStateAction<SortEdits>>;
    loadError: Error | null;
    onReload: () => void;
    onClose: () => void;
    onSetUp: () => void;
    onAddCard: () => void;
}

export function SortSession({
    isOpen,
    isShowing,
    sources,
    edits,
    onEdits,
    loadError,
    onReload,
    onClose,
    onSetUp,
    onAddCard,
}: SortSessionProps) {
    const {
        today,
        members,
        categories,
        expenses,
        goals,
        hasToken,
        canLinkRecurring,
    } = sources;
    const addRecurring = useAddRecurringItemMutation();
    const updateRecurring = useUpdateRecurringItemMutation();
    const confirmItem = useConfirmInboxItemMutation(SHOWS_OWN_ERRORS);
    const confirmBill = useConfirmCardPaymentMutation(SHOWS_OWN_ERRORS);
    const resolveItem = useResolveInboxItemMutation(SHOWS_OWN_ERRORS);
    const replaceLogged = useReplaceLoggedExpenseMutation(SHOWS_OWN_ERRORS);
    const dismissDuplicate = useDismissDuplicateMutation(SHOWS_OWN_ERRORS);
    const undoConfirm = useUndoInboxConfirmMutation(SHOWS_OWN_ERRORS);
    const bubby = useOptionalBubby();

    /** Gone from here, whatever a refetch in between still says. */
    const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
    /** Brought back by an undo that the server may not have caught up with. */
    const [restored, setRestored] = useState<Record<string, InboxItem>>({});
    const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
    const [savedHere, setSavedHere] = useState<ReadonlySet<string>>(new Set());
    const [failures, setFailures] = useState<Record<string, Failure>>({});
    const [history, setHistory] = useState<Done[]>([]);
    const [toast, setToast] = useState<SortToastMessage | null>(null);
    const [mode, setMode] = useState<"cards" | "list">("cards");
    const [activeId, setActiveId] = useState<string | null>(null);
    const [askingId, setAskingId] = useState<string | null>(null);
    const [enter, setEnter] = useState<{
        id: string;
        from: SwipeDirection;
        nonce: number;
    } | null>(null);
    const [picker, setPicker] = useState<{ id: string; saves: boolean } | null>(
        null,
    );
    const [splitId, setSplitId] = useState<string | null>(null);
    const [form, setForm] = useState<{ id: string; saves: boolean } | null>(
        null,
    );
    /** The item picker, or the form for a new one. */
    const [linking, setLinking] = useState<{
        id: string;
        view: "pick" | "create";
        saves: boolean;
    } | null>(null);
    const [newItemPrefill, setNewItemPrefill] =
        useState<AddRecurringModalProps["prefill"]>();
    /** Made here, until the list is refetched with it. */
    const [createdItem, setCreatedItem] = useState<RecurringItem | null>(null);
    const recurringItems = useMemo(
        () =>
            createdItem &&
            !sources.recurringItems.some((i) => i.id === createdItem.id)
                ? [...sources.recurringItems, createdItem]
                : sources.recurringItems,
        [sources.recurringItems, createdItem],
    );
    const canShare = members.length !== 1;
    const [nudge, setNudge] = useState(takeNudge);
    const [defaultShared] = useState(
        () => (getStoredLastSplit() ?? false) && members.length !== 1,
    );
    const [tracker] = useState(() => new InboxSessionTracker());

    const deckRef = useRef<SortDeckHandle>(null);
    const nextKey = useRef(0);
    /** One change at a time per item, so an undo waits for its save. */
    const pending = useRef(new Map<string, Promise<unknown>>());
    /** Keys of undone choices: a save can fail before React has rendered. */
    const undone = useRef(new Set<number>());
    /** The newest save or discard of each item, by its key in the history. */
    const lastChange = useRef(new Map<string, number>());
    /** Undos the server hasn't taken: the item's next change needs them first. */
    const owedUndos = useRef(new Map<string, () => Promise<unknown>>());
    /** Reopening the sheet starts a new session while this one still saves. */
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const pickTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(
        () => () => {
            clearTimeout(toastTimer.current);
            clearTimeout(pickTimer.current);
        },
        [],
    );

    const items = useMemo(() => {
        const listed = new Set(sources.items.map((i) => i.id));
        return [
            ...Object.values(restored).filter((i) => !listed.has(i.id)),
            ...sources.items,
        ].filter((i) => !hidden.has(i.id));
    }, [sources.items, restored, hidden]);

    /** Saves replayed from the outbox only show their id on the item. */
    const ownExpenses = useMemo(() => {
        const sorted = new Set(
            history.flatMap((d) =>
                d.kind === "saved" ? d.items.map((i) => i.id) : [],
            ),
        );
        return new Set([
            ...savedHere,
            ...sources.confirmed.flatMap((c) =>
                sorted.has(c.id) && c.expense_id ? [c.expense_id] : [],
            ),
        ]);
    }, [savedHere, history, sources.confirmed]);

    const views = useMemo(
        () =>
            buildSortViews({
                items,
                categories: sources.categories,
                rules: sources.rules,
                expenses: sources.expenses,
                cards: sources.cards,
                statements: sources.statements,
                drafts: edits.drafts,
                pickedCards: edits.pickedCards,
                kinds: edits.kinds,
                newStatements: edits.newStatements,
                dismissed,
                savedHere: ownExpenses,
                defaultShared,
                canShare,
                recurringItems,
                confirmed: sources.confirmed,
                today,
            }),
        [
            items,
            sources.categories,
            sources.rules,
            sources.expenses,
            sources.cards,
            sources.statements,
            edits.drafts,
            edits.pickedCards,
            edits.kinds,
            edits.newStatements,
            dismissed,
            ownExpenses,
            defaultShared,
            canShare,
            recurringItems,
            sources.confirmed,
            today,
        ],
    );
    const groups = useMemo(() => groupSortViews(views), [views]);
    const yours = useSortHalves(sources.halves, categories);
    /** Fixed while on the cards, so an edit never moves the card you are on. */
    const [order, setOrder] = useState(() =>
        settleOrder(
            groups,
            yours.halves.map((h) => h.id),
        ),
    );
    const deck = useMemo(() => orderViews(views, order), [views, order]);
    const queue = useMemo(
        () => buildQueue(deck, yours.halves, order),
        [deck, yours.halves, order],
    );
    const current = queue.find((e) => e.id === activeId) ?? queue[0];
    /** The capture on top; not set while a half is. */
    const top = current?.view;
    const next = current && entryAfter(queue, current.id);
    const toSort = items.length + yours.halves.length;
    const lastDone = history[history.length - 1];
    const canUndo = Boolean(lastDone?.undo);

    const categoryById = useMemo(
        () => new Map(categories.map((c) => [c.id, c])),
        [categories],
    );
    const failureText = useMemo(
        () =>
            Object.fromEntries(
                Object.entries(failures).map(([id, f]) => [id, f.title]),
            ),
        [failures],
    );

    // Inbox Zero: pending went to 0 while the sheet is open
    useEffect(() => {
        if (isOpen) tracker.update(toSort, getTodayDateString());
    }, [isOpen, toSort, tracker]);

    const latest = useRef({
        views,
        queue,
        history,
        topId: top?.item.id,
        itemCount: 0,
    });
    useLayoutEffect(() => {
        latest.current = {
            views,
            queue,
            history,
            topId: top?.item.id,
            itemCount: items.length,
        };
    });
    const attemptTop = useCallback((direction: SwipeDirection) => {
        deckRef.current?.attempt(direction, "button");
    }, []);
    const viewOf = (id: string) =>
        latest.current.views.find((v) => v.item.id === id);
    const idAfter = (id: string) => entryAfter(latest.current.queue, id)?.id;

    // ---- Saving, discarding and undoing ----

    const showToast = useCallback(
        (message: Omit<SortToastMessage, "key">, key: number) => {
            clearTimeout(toastTimer.current);
            setToast({ ...message, key });
            toastTimer.current = setTimeout(
                () => setToast(null),
                message.price || message.action
                    ? PRICE_TOAST_MS
                    : message.canUndo
                      ? TOAST_MS
                      : SHORT_TOAST_MS,
            );
        },
        [],
    );

    const queued = useCallback(
        <T,>(id: string, run: () => Promise<T>): Promise<T> => {
            const before = pending.current.get(id) ?? Promise.resolve();
            const go = async () => {
                const undo = owedUndos.current.get(id);
                if (undo) {
                    await undo();
                    owedUndos.current.delete(id);
                }
                return run();
            };
            const mine = before.then(go, go);
            pending.current.set(id, mine);
            return mine;
        },
        [],
    );
    /** An undo stays owed until it works. */
    const queuedUndo = (id: string, run: () => Promise<unknown>) => {
        const before = pending.current.get(id) ?? Promise.resolve();
        const go = async () => {
            owedUndos.current.set(id, run);
            await run();
            owedUndos.current.delete(id);
        };
        const mine = before.then(go, go);
        pending.current.set(id, mine);
        return mine;
    };

    const hide = (ids: string[]) =>
        setHidden((prev) => new Set([...prev, ...ids]));
    const unhide = (ids: string[]) =>
        setHidden(
            (prev) => new Set([...prev].filter((id) => !ids.includes(id))),
        );

    /** Takes the items off screen, remembers the choice and moves on. */
    const finish = (
        done: Omit<Done, "key">,
        message: Omit<SortToastMessage, "key" | "canUndo">,
        nextId: string | undefined,
    ): Done => {
        const entry: Done = { ...done, key: ++nextKey.current };
        const ids = entry.items.map((i) => i.id);
        if (entry.kind !== "kept") {
            hide(ids);
            for (const id of ids) lastChange.current.set(id, entry.key);
        }
        setHistory((prev) => [...prev, entry]);
        setFailures((prev) => without(prev, ids));
        setAskingId(null);
        setActiveId(nextId ?? null);
        showToast({ ...message, canUndo: Boolean(entry.undo) }, entry.key);
        return entry;
    };

    /** With the sheet closed there is no card to show it on. */
    const reportIfClosed = (title: string, subtitle: string) => {
        if (!isShowing() || !mounted.current)
            emitAppEvent("app:error", { title, subtitle });
    };

    /** Saving failed: the items come back, with why. */
    const bringBack = (entry: Done, error: unknown, isPair: boolean) => {
        // Undone while it was still saving: they are back already
        if (undone.current.has(entry.key)) return;
        const message = error instanceof Error ? error.message : "Try again.";
        const title =
            entry.kind === "discarded" ? "Couldn't discard" : "Couldn't save";
        reportIfClosed(title, message);
        const ids = entry.items.map((i) => i.id);
        feedback.routine("error");
        setHistory((prev) => prev.filter((d) => d.key !== entry.key));
        if (error instanceof InboxUndoConflictError) {
            // Its earlier save was edited since, so that one stays
            showToast({ text: message, canUndo: false }, ++nextKey.current);
            return;
        }
        setRestored((prev) => ({
            ...prev,
            ...Object.fromEntries(entry.items.map((i) => [i.id, i])),
        }));
        unhide(ids);
        setActiveId(entry.focusId);
        setEnter({
            id: entry.focusId,
            from: entry.direction,
            nonce: ++nextKey.current,
        });
        if (isPair) {
            showToast(
                { text: `${title}. Try again.`, canUndo: false },
                ++nextKey.current,
            );
            return;
        }
        clearTimeout(toastTimer.current);
        setToast(null);
        setFailures((prev) => ({
            ...prev,
            ...Object.fromEntries(
                ids.map((id) => [
                    id,
                    { title, message, direction: entry.direction },
                ]),
            ),
        }));
    };

    /** An answer may already be saved, so it is always sent again. */
    const needsSwitch = ({ item, payment, answered }: SortView) =>
        Boolean(answered) ||
        (item.kind === "card_payment") !== Boolean(payment);

    /** The item costs something else now: save that as its price. */
    const updatePrice = (item: RecurringItem, amount: number) => {
        haptics.tick();
        showToast(
            { text: `${item.name} updated`, canUndo: false },
            ++nextKey.current,
        );
        updateRecurring.mutate(
            { id: item.id, amount },
            {
                onError: () =>
                    showToast(
                        { text: "Couldn't update. Try again.", canUndo: false },
                        ++nextKey.current,
                    ),
            },
        );
    };

    const save = (view: SortView, via: "swipe" | "button" | "edit") => {
        const { item, draft, payment } = view;
        const after = idAfter(item.id);
        const undo = canUndoConfirm(item) ? "confirm" : null;
        const remembers = Boolean(view.answered) && canRememberKind(item);
        const base = {
            kind: "saved" as const,
            items: [item],
            direction: "right" as const,
            undo: undo as Done["undo"],
            focusId: item.id,
        };
        if (payment) {
            const { card, plan, newStatement } = payment;
            if (!card) return;
            const entry = finish(base, { text: "Bill marked paid" }, after);
            queued(item.id, () =>
                confirmBill.mutateAsync({
                    itemId: item.id,
                    input: {
                        cardId: card.id,
                        statementId:
                            plan?.kind === "existing"
                                ? plan.statement.id
                                : null,
                        newMonth: newStatement?.month ?? null,
                        newDueDate: newStatement?.dueDate ?? null,
                    },
                    switchKind: needsSwitch(view),
                    rememberPayee: remembers ? item.merchant_key : undefined,
                }),
            ).catch((err) => bringBack(entry, err, false));
            return;
        }
        const { paysFor } = view;
        const input = {
            ...buildExpenseInputFromDraft(draft, item.household_id),
            id: generateUuid(),
            ...(paysFor
                ? {
                      recurring_item_id: paysFor.item.id,
                      recurring_due_on: paysFor.dueOn,
                  }
                : {}),
        };
        const newPrice =
            paysFor && showsLatestPrice(paysFor.item, paysFor.dueOn)
                ? changedPrice(
                      paysFor.item,
                      input,
                      (edits.splits[item.id]?.people ?? 1) > 1,
                  )
                : null;
        // An undone card comes back as it was saved, before the payment is gone
        if (paysFor)
            onEdits((prev) => ({
                ...prev,
                drafts: { ...prev.drafts, [item.id]: draft },
            }));
        setSavedHere((prev) => new Set([...prev, input.id]));
        const entry = finish(
            { ...base, expenseId: input.id },
            paysFor
                ? {
                      text: `${paysFor.item.name} paid`,
                      price:
                          newPrice === null
                              ? undefined
                              : {
                                    was: paysFor.item.amount,
                                    now: newPrice,
                                    onUpdate: () =>
                                        updatePrice(paysFor.item, newPrice),
                                },
                  }
                : {
                      text: "Saved",
                      amount: formatCaptured(draft.amount, draft.currencyCode),
                  },
            after,
        );
        queued(item.id, () =>
            confirmItem.mutateAsync({
                item,
                input,
                via,
                guessedCategoryId: view.guessId,
                switchKind: needsSwitch(view),
                isSpend: remembers,
                forgetsItem: Boolean(view.wasSuggested) && !paysFor,
                onConfirmed: (expenseId) =>
                    setSavedHere((prev) => new Set([...prev, expenseId])),
            }),
        )
            .then(() => {
                if (draft.tags.length > 0) storeRecentTags(draft.tags);
            })
            .catch((err) => bringBack(entry, err, false));
    };

    /** `focusId`: the card to return to, when it isn't the discarded one. */
    const discard = (
        targets: InboxItem[],
        reason: "discarded" | "duplicate",
        text: string,
        nextId: string | undefined,
        focusId = targets[0]?.id ?? "",
    ) => {
        if (targets.length === 0) return;
        const entry = finish(
            {
                kind: "discarded",
                items: targets,
                direction: "left",
                undo: "discard",
                focusId,
            },
            { text },
            nextId,
        );
        const remaining = Math.max(
            0,
            latest.current.itemCount - targets.length,
        );
        const isPair = reason === "duplicate";
        void Promise.allSettled(
            targets.map((item) =>
                queued(item.id, () =>
                    resolveItem.mutateAsync({ id: item.id, reason }),
                ).then(() =>
                    emitInboxEvent("inbox:item-discarded", {
                        itemId: item.id,
                        reason,
                        remaining,
                    }),
                ),
            ),
        ).then((results) => {
            const failed = targets.filter(
                (_, i) => results[i].status === "rejected",
            );
            if (failed.length === 0) return;
            const first = results.find((r) => r.status === "rejected");
            if (failed.length === targets.length) {
                bringBack(entry, first?.reason, isPair);
                return;
            }
            reportIfClosed("Couldn't discard", "Find it in Sort Spend.");
            // Some of a batch: only those come back
            unhide(failed.map((i) => i.id));
            setHistory((prev) =>
                prev.map((d) =>
                    d.key === entry.key
                        ? {
                              ...d,
                              items: d.items.filter((i) => !failed.includes(i)),
                          }
                        : d,
                ),
            );
            showToast(
                {
                    text: `Couldn't discard ${failed.length}`,
                    canUndo: false,
                },
                ++nextKey.current,
            );
        });
    };

    const keepBoth = (view: SortView) => {
        const { duplicate, item } = view;
        const pair =
            duplicate?.kind === "captured"
                ? [item, duplicate.view.item]
                : [item];
        const ids = pair.map((i) => i.id);
        setDismissed((prev) => ({
            ...prev,
            ...Object.fromEntries(ids.map((id) => [id, true])),
        }));
        finish(
            {
                kind: "kept",
                items: pair,
                direction: "right",
                undo: "dismiss",
                focusId: item.id,
            },
            { text: "Kept both" },
            item.id,
        );
        // Unsaved, it still holds until the sheet closes
        if (canUndoConfirm(item))
            queued(item.id, () =>
                dismissDuplicate.mutateAsync({ itemIds: ids, dismissed: true }),
            ).catch(() => {});
    };

    const keepOne = (id: string, side: KeepSide) => {
        const view = viewOf(id);
        const duplicate = view?.duplicate;
        if (!view || !duplicate) return;
        const after = idAfter(id);
        if (side === "other") {
            const twin =
                duplicate.kind === "captured" ? duplicate.view : undefined;
            discard(
                [view.item],
                "duplicate",
                !twin
                    ? "Kept the logged one"
                    : twin.payment
                      ? "Kept the card payment"
                      : "Kept the earlier one",
                twin?.item.id ?? after,
            );
            return;
        }
        if (duplicate.kind === "captured") {
            discard(
                [duplicate.view.item],
                "duplicate",
                duplicate.view.payment
                    ? "Kept the spend"
                    : "Kept the later one",
                id,
                id,
            );
            return;
        }
        const { expense } = duplicate;
        const { draft } = view;
        const loggedRate = Number(expense.exchange_rate);
        const rated =
            !draft.customExchangeRate &&
            expense.original_currency === draft.currencyCode &&
            loggedRate > 0
                ? { ...draft, customExchangeRate: loggedRate }
                : draft;
        if (!hasKnownRate(rated)) {
            setForm({ id, saves: false });
            return;
        }
        const input = buildExpenseInputFromDraft(rated, view.item.household_id);
        const entry = finish(
            {
                kind: "saved",
                items: [view.item],
                direction: "right",
                undo: canUndoConfirm(view.item) ? "confirm" : null,
                focusId: id,
            },
            { text: "Updated the logged one" },
            after,
        );
        queued(id, () =>
            replaceLogged.mutateAsync({
                item: view.item,
                expenseId: expense.id,
                // A goal pays for it already, so it has no category to change
                input: expense.goal_id
                    ? { ...input, category_id: null }
                    : input,
                switchKind: needsSwitch(view),
            }),
        ).catch((err) => bringBack(entry, err, true));
    };

    const commit = (id: string, direction: SwipeDirection, via: SortVia) => {
        const view = viewOf(id);
        if (!view) return;
        if (view.duplicate) {
            if (direction === "right") keepBoth(view);
            else keepOne(id, "other");
        } else if (direction === "right") {
            if (!view.blocker) save(view, via);
        } else {
            discard(
                [view.item],
                "discarded",
                `Discarded ${view.draft.item || view.item.merchant}`,
                idAfter(id),
            );
        }
    };

    // ---- Your half of a shared spend ----

    const sortHalf = (expense: Expense, categoryId: string) => {
        const sorting = yours.sort(expense, categoryId);
        const { remember } = sorting;
        haptics.tick();
        const entry = finish(
            {
                kind: "half",
                items: [],
                direction: "right",
                undo: "half",
                focusId: expense.id,
                half: sorting,
            },
            remember
                ? {
                      text: `Always use ${remember.category} for ${remember.source}?`,
                      action: {
                          label: "Always",
                          onAction: () => rememberHalf(sorting),
                      },
                  }
                : { text: "Kept in Buffer" },
            idAfter(expense.id),
        );
        sorting.saved.catch((err) => {
            if (undone.current.has(entry.key)) return;
            setHistory((prev) => prev.filter((d) => d.key !== entry.key));
            clearTimeout(toastTimer.current);
            setToast(null);
            // Deleted or unshared meanwhile: the card just goes
            if (isHalfGone(err)) return;
            feedback.routine("error");
            reportIfClosed(
                "Couldn't save",
                err instanceof Error ? err.message : "Try again.",
            );
            setActiveId(expense.id);
        });
    };

    const rememberHalf = (sorting: HalfSort) => {
        const { remember } = sorting;
        if (!remember) return;
        haptics.tick();
        showToast(
            {
                text: `Always ${remember.category} for ${remember.source}`,
                canUndo: true,
            },
            ++nextKey.current,
        );
        remember.run().then(
            (alsoSorted) =>
                setHistory((prev) =>
                    prev.map((d) =>
                        d.half === sorting ? { ...d, alsoSorted } : d,
                    ),
                ),
            () =>
                showToast(
                    {
                        text: "Couldn't remember that. Try again.",
                        canUndo: true,
                    },
                    ++nextKey.current,
                ),
        );
    };

    const undoHalf = (entry: Done) => {
        entry.half?.undo().catch(() => {
            setHistory((prev) => [...prev, entry]);
            reportIfClosed("Couldn't undo", "Try again in Spend.");
            feedback.routine("error");
            showToast(
                { text: "Couldn't undo. Try again.", canUndo: false },
                ++nextKey.current,
            );
        });
    };

    const undoLast = () => {
        const entry = latest.current.history.at(-1);
        if (!entry?.undo) return;
        const ids = entry.items.map((i) => i.id);
        undone.current.add(entry.key);
        haptics.lightTap();
        clearTimeout(toastTimer.current);
        setToast(null);
        setAskingId(null);
        setHistory((prev) => prev.filter((d) => d.key !== entry.key));
        setActiveId(entry.focusId);
        if (entry.undo === "half") {
            undoHalf(entry);
            return;
        }
        setEnter({
            id: entry.focusId,
            from: entry.direction,
            nonce: ++nextKey.current,
        });
        if (entry.undo === "dismiss") {
            setDismissed((prev) => ({
                ...prev,
                ...Object.fromEntries(ids.map((id) => [id, false])),
            }));
            if (canUndoConfirm(entry.items[0]))
                queued(entry.items[0].id, () =>
                    dismissDuplicate.mutateAsync({
                        itemIds: ids,
                        dismissed: false,
                    }),
                ).catch(() => {});
            return;
        }
        setRestored((prev) => ({
            ...prev,
            ...Object.fromEntries(entry.items.map((i) => [i.id, i])),
        }));
        unhide(ids);
        void Promise.allSettled(
            entry.items.map((item) =>
                queuedUndo(item.id, () =>
                    entry.undo === "discard"
                        ? resolveItem.mutateAsync({
                              id: item.id,
                              reason: "pending",
                              item,
                          })
                        : undoConfirm.mutateAsync({
                              item,
                              expenseId: entry.expenseId,
                          }),
                ),
            ),
        ).then((results) => {
            // Sorted again since: that change retries the undo by itself
            const failed = entry.items.filter(
                (item, i) =>
                    results[i].status === "rejected" &&
                    (lastChange.current.get(item.id) ?? 0) <= entry.key,
            );
            if (failed.length === 0) return;
            const error = results.find((r) => r.status === "rejected")?.reason;
            const isFinal = error instanceof InboxUndoConflictError;
            const key = ++nextKey.current;
            hide(failed.map((i) => i.id));
            setHistory((prev) => [
                ...prev,
                {
                    ...entry,
                    key,
                    items: failed,
                    undo: isFinal ? null : entry.undo,
                },
            ]);
            reportIfClosed(
                "Couldn't undo",
                isFinal ? error.message : "Try again in Spend.",
            );
            feedback.routine("error");
            showToast(
                {
                    text: isFinal ? error.message : "Couldn't undo. Try again.",
                    canUndo: false,
                },
                ++nextKey.current,
            );
        });
    };

    // ---- Editing ----

    const patchDraft = (id: string, patch: Partial<ExpenseFormDraft>) => {
        const view = viewOf(id);
        if (!view) return;
        onEdits((prev) => {
            const draft = prev.drafts[id] ?? view.draft;
            const split = prev.splits[id] ?? NO_SPLIT;
            let change = patch;
            let nextSplit = split;
            const amountTyped =
                patch.amount !== undefined && patch.amount !== draft.amount;
            if (
                amountTyped ||
                (patch.currencyCode &&
                    patch.currencyCode !== draft.currencyCode)
            ) {
                // A typed amount is the share now, not the calculator's
                nextSplit = NO_SPLIT;
                change = {
                    remarks: withSplitNote(draft.remarks, null),
                    ...patch,
                };
            } else if (
                patch.isShared !== undefined &&
                patch.isShared !== draft.isShared &&
                split.people > 1
            ) {
                const applied = applySplit(
                    draft,
                    split,
                    { ...split, mine: patch.isShared ? 2 : 1 },
                    (total) => formatCaptured(total, draft.currencyCode),
                );
                change = { ...patch, ...applied.patch };
                nextSplit = applied.split;
                // Chosen by hand, so it outlasts the split
                if (nextSplit.base)
                    nextSplit = {
                        ...nextSplit,
                        base: { ...nextSplit.base, isShared: patch.isShared },
                    };
            }
            return {
                ...prev,
                drafts: { ...prev.drafts, [id]: { ...draft, ...change } },
                splits: { ...prev.splits, [id]: nextSplit },
            };
        });
    };

    const changeSplit = (id: string, nextSplit: SplitState) => {
        const view = viewOf(id);
        if (!view) return;
        onEdits((prev) => {
            const draft = prev.drafts[id] ?? view.draft;
            const { split, patch } = applySplit(
                draft,
                prev.splits[id] ?? NO_SPLIT,
                nextSplit,
                (total) => formatCaptured(total, draft.currencyCode),
            );
            return {
                ...prev,
                drafts: { ...prev.drafts, [id]: { ...draft, ...patch } },
                splits: { ...prev.splits, [id]: split },
            };
        });
    };

    const rename = (id: string, name: string) => {
        const view = viewOf(id);
        if (!view) return;
        const { categoryId, isGoalSpend, payerId } = view.draft;
        const guess =
            categoryId || isGoalSpend
                ? null
                : guessCategoryId(
                      name,
                      filterCategoriesForMember(categories, payerId).filter(
                          (c) => isGuessableCategory(c),
                      ),
                  );
        patchDraft(id, {
            item: name,
            ...(guess ? { categoryId: guess } : {}),
        });
    };

    /** Answers "Paying a card?". Saving still takes a swipe. */
    const answerKind = (id: string, kind: InboxItemKind) => {
        haptics.tick();
        setAskingId(null);
        setFailures((prev) => without(prev, [id]));
        onEdits((prev) => ({ ...prev, kinds: { ...prev.kinds, [id]: kind } }));
    };

    /** A category was picked: save too, when that is what was asked for. */
    const pickCategory = (id: string, categoryId: string, saves: boolean) => {
        // A category answers "Paying a card?" too
        if (viewOf(id)?.hint) answerKind(id, "expense");
        patchDraft(id, {
            categoryId,
            categoryManuallySelected: true,
            isGoalSpend: false,
        });
        haptics.tick();
        if (saves) saveSoon(id);
    };

    const pickRecurring = (id: string, item: RecurringItem, saves: boolean) => {
        const view = viewOf(id);
        if (!view) return;
        patchDraft(
            id,
            recurringDraftPatch(item, categories, view.draft.payerId, canShare),
        );
        if (saves) saveSoon(id);
    };

    /** Takes the item off, with what it filled in unless that was changed. */
    const removeRecurring = (id: string) => {
        const view = viewOf(id);
        if (!view?.paysFor || !view.unlinked) return;
        const { draft, unlinked, paysFor } = view;
        const filled = recurringDraftPatch(
            paysFor.item,
            categories,
            draft.payerId,
            canShare,
        );
        haptics.tick();
        patchDraft(id, {
            recurringItemId: undefined,
            ...(filled.categoryId === draft.categoryId
                ? {
                      categoryId: unlinked.categoryId,
                      categoryManuallySelected: Boolean(unlinked.categoryId),
                  }
                : {}),
            ...(filled.isShared === draft.isShared
                ? { isShared: unlinked.isShared }
                : {}),
        });
    };

    const createRecurring = (view: SortView) => {
        const { draft } = view;
        setNewItemPrefill({
            name: draft.item.trim(),
            type: "subscription",
            amount: convertToSGD(
                draft.amount,
                draft.currencyCode,
                draft.customExchangeRate,
            ).amountInSGD,
            frequency: "monthly",
            owner_id: draft.isShared ? "joint" : draft.payerId,
            due_day: Number(draft.date.slice(8, 10)),
            // From this charge on, so earlier months don't gain a planned cost
            start_date: draft.date,
            category_id: draft.categoryId || null,
        });
        setLinking((prev) => prev && { ...prev, view: "create" });
    };

    /** Saves after a moment, so the answer shows before the card leaves. */
    const saveSoon = (id: string) => {
        clearTimeout(pickTimer.current);
        pickTimer.current = setTimeout(() => {
            setAskingId(null);
            saveNow(id);
        }, AFTER_PICK_MS);
    };

    /** Saves this item, even if another card came back on top meanwhile. */
    const saveNow = (id: string) => {
        const view = viewOf(id);
        if (deckRef.current && latest.current.topId === id) attemptTop("right");
        else if (view?.blocker && !view.duplicate) askFor(id);
        else commit(id, "right", "button");
    };

    /** Saving needs something first: ask for it where it can be answered. */
    const askFor = (id: string) => {
        const blocker = viewOf(id)?.blocker;
        if (!blocker) return;
        if (blocker === "rate" || blocker === "amount" || blocker === "name") {
            setForm({ id, saves: true });
        } else if (
            mode === "list" &&
            blocker === "category" &&
            !viewOf(id)?.payOptions
        ) {
            setPicker({ id, saves: true });
        } else {
            setAskingId(id);
            if (mode === "list") openCard(id);
        }
    };

    const showCards = () => {
        setOrder(
            settleOrder(
                groups,
                yours.halves.map((h) => h.id),
            ),
        );
        setMode("cards");
    };
    const openCard = (id: string) => {
        setActiveId(id);
        showCards();
    };

    // ---- Keyboard ----

    const chipsFor = (view: SortView): Category[] => {
        const { payerId, categoryId } = view.draft;
        const likely = topCategoriesForMember(
            expenses,
            filterCategoriesForMember(categories, payerId),
            payerId,
            view.guessId,
            CHIP_COUNT,
            today,
        );
        const picked = categoryById.get(categoryId);
        return !picked || likely.some((c) => c.id === picked.id)
            ? likely
            : [picked, ...likely.slice(0, CHIP_COUNT - 1)];
    };

    const onKey = (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        // The field a key was typed in may already be closed by that key, so
        // look at where it was typed, not at what has focus now
        const el = e.target instanceof HTMLElement ? e.target : null;
        const tag = el?.tagName.toLowerCase();
        if (
            tag === "input" ||
            tag === "textarea" ||
            tag === "select" ||
            el?.isContentEditable
        )
            return;
        if (e.defaultPrevented) return;
        if (document.querySelectorAll('[role="dialog"]').length > 1) return;
        if (e.key === "z" || e.key === "Z") {
            e.preventDefault();
            undoLast();
            return;
        }
        if (!current || mode !== "cards") return;
        const move = (by: 1 | -1) => {
            const to = queue[queue.indexOf(current) + by];
            if (to) setActiveId(to.id);
        };
        if (e.key === "ArrowUp" || e.key === "[") move(-1);
        else if (e.key === "ArrowDown" || e.key === "]") move(1);
        // A half is only sorted by picking on its card
        else if (!top) return;
        else if (e.key === "ArrowLeft") attemptTop("left");
        else if (
            e.key === "ArrowRight" ||
            (e.key === "Enter" && tag !== "button")
        )
            attemptTop("right");
        else if (/^[12]$/.test(e.key) && top.hint && !top.duplicate)
            answerKind(top.item.id, e.key === "1" ? "card_payment" : "expense");
        else if (
            /^[1-9]$/.test(e.key) &&
            !top.payment &&
            !top.hint &&
            !top.duplicate
        ) {
            const chip = chipsFor(top)[Number(e.key) - 1];
            if (!chip) return;
            pickCategory(top.item.id, chip.id, askingId === top.item.id);
        } else return;
        e.preventDefault();
    };
    const onKeyRef = useRef(onKey);
    useLayoutEffect(() => {
        onKeyRef.current = onKey;
    });
    useEffect(() => {
        if (!isOpen) return;
        const listener = (e: KeyboardEvent) => onKeyRef.current(e);
        window.addEventListener("keydown", listener);
        return () => window.removeEventListener("keydown", listener);
    }, [isOpen]);

    // ---- Rendering ----

    const memberOf = (id: string) => members.find((mb) => mb.id === id) ?? null;
    const partnerOf = (id: string) =>
        members.find((mb) => mb.id !== id) ?? null;

    const deckCard = (view: SortView): DeckCard => {
        const { item, draft } = view;
        const { id } = item;
        const payer = memberOf(draft.payerId);
        if (view.duplicate) {
            return {
                key: `${id}:pair`,
                itemId: id,
                label: `Likely duplicate: ${item.merchant}`,
                content: (
                    <SortFaceOff
                        view={view}
                        today={today}
                        categories={categoryById}
                        members={members}
                        payer={payer}
                        onKeep={(side) => keepOne(id, side)}
                    />
                ),
            };
        }
        const asking = askingId === id && Boolean(view.blocker);
        return {
            key: id,
            itemId: id,
            label: draft.item || item.merchant,
            content: (
                <SortCard
                    view={view}
                    today={today}
                    payer={payer}
                    partner={partnerOf(draft.payerId)}
                    members={members}
                    category={categoryById.get(draft.categoryId)}
                    goalName={
                        goals.find((g) => g.id === draft.selectedGoalId)?.title
                    }
                    chips={view.payment || view.hint ? [] : chipsFor(view)}
                    names={namesUsedBefore(
                        item,
                        draft.item,
                        sources.confirmed,
                        expenses,
                    )}
                    split={edits.splits[id] ?? NO_SPLIT}
                    asking={asking}
                    error={failures[id]}
                    onRetry={() =>
                        attemptTop(failures[id]?.direction ?? "right")
                    }
                    onPickCategory={(categoryId) =>
                        pickCategory(id, categoryId, asking)
                    }
                    onMoreCategories={() => setPicker({ id, saves: asking })}
                    categories={categories}
                    onLinkRecurring={
                        canLinkRecurring
                            ? () =>
                                  setLinking({
                                      id,
                                      view: "pick",
                                      saves: asking,
                                  })
                            : undefined
                    }
                    onPickRecurring={(picked) =>
                        pickRecurring(id, picked, asking)
                    }
                    onRemoveRecurring={() => removeRecurring(id)}
                    onRename={(name) => rename(id, name)}
                    onAmount={(amount) => patchDraft(id, { amount })}
                    onToggleShared={() => {
                        haptics.tick();
                        patchDraft(id, {
                            isShared: !draft.isShared,
                            splitRatio: 0.5,
                        });
                    }}
                    onOpenSplit={() => setSplitId(id)}
                    onEditAll={() => setForm({ id, saves: false })}
                    onKind={(kind) => answerKind(id, kind)}
                    onAddCard={() => {
                        onClose();
                        onAddCard();
                    }}
                    onPickCard={(cardId) =>
                        onEdits((prev) => ({
                            ...prev,
                            pickedCards: { ...prev.pickedCards, [id]: cardId },
                        }))
                    }
                    onNewStatementChange={(patch) =>
                        onEdits((prev) => ({
                            ...prev,
                            newStatements: {
                                ...prev.newStatements,
                                [id]: { ...prev.newStatements[id], ...patch },
                            },
                        }))
                    }
                />
            ),
        };
    };

    const halfProps = (half: Expense) => ({
        expense: half,
        today,
        memberId: yours.memberId,
        members,
        categories,
        error: yours.failures[half.id],
    });
    /** What peeks from behind the top card. */
    const behind = (entry: QueueEntry): DeckCard =>
        entry.view
            ? deckCard(entry.view)
            : {
                  key: entry.id,
                  itemId: entry.id,
                  label: entry.half.item,
                  // Only peeks from behind, and can't be tapped
                  content: (
                      <HalfCard {...halfProps(entry.half)} onPick={() => {}} />
                  ),
              };

    const saveStamp = !top
        ? ""
        : top.duplicate
          ? "KEEP BOTH"
          : top.blocker
            ? ["kind", "category", "card"].includes(top.blocker)
                ? "PICK ONE"
                : "NOT YET"
            : top.payment
              ? "PAID"
              : "SAVE";
    const saveLabel = top?.duplicate
        ? "Keep both"
        : top?.payment?.plan?.kind === "new"
          ? "Create & Pay"
          : "Confirm";

    const segments = history.flatMap((d) =>
        d.kind === "kept"
            ? []
            : d.kind === "half"
              ? Array.from(
                    { length: 1 + (d.alsoSorted ?? 0) },
                    () => "saved" as const,
                )
              : d.items.map(() => d.kind as "saved" | "discarded"),
    );
    const total = segments.length + views.length + yours.halves.length;
    const celebrating = segments.length > 0;
    const pickerView = views.find((v) => v.item.id === picker?.id);
    const pickerHalf = yours.halves.find((h) => h.id === picker?.id);
    const halfChoices =
        pickerHalf && getHalfChoices(pickerHalf, yours.memberId, categories);
    const splitView = views.find((v) => v.item.id === splitId);
    const formView = views.find((v) => v.item.id === form?.id);
    const linkingView = views.find((v) => v.item.id === linking?.id);
    const myPenguin = bubby?.penguins[0];

    return (
        <div
            className={`flex min-h-0 flex-col ${
                current || celebrating ? "h-[92dvh] sm:h-184" : ""
            }`}
        >
            <ModalHeader
                title={toSort > 0 ? `${toSort} to sort` : "To Sort"}
                onClose={onClose}
                className={current ? "border-b-0 py-1.5! sm:pt-4!" : ""}
                actions={
                    current && (
                        <SegmentedTabs
                            ariaLabel="View"
                            className="w-auto! rounded-xl! p-0.5!"
                            tabClassName="h-9 w-11 px-0! rounded-lg!"
                            activeTab={mode}
                            onChange={(id) =>
                                id === "cards" ? showCards() : setMode("list")
                            }
                            tabs={[
                                {
                                    id: "cards",
                                    label: (
                                        <span className="sr-only">Cards</span>
                                    ),
                                    icon: (
                                        <GalleryHorizontal
                                            className="h-4.5 w-4.5"
                                            strokeWidth={2.5}
                                        />
                                    ),
                                },
                                {
                                    id: "list",
                                    label: (
                                        <span className="sr-only">List</span>
                                    ),
                                    icon: (
                                        <List
                                            className="h-4.5 w-4.5"
                                            strokeWidth={2.5}
                                        />
                                    ),
                                },
                            ]}
                        />
                    )
                }
            />
            <SortToast message={toast} onUndo={undoLast} />

            {loadError && (
                <div className="shrink-0 px-3 pb-2">
                    <QueryErrorAlert error={loadError} onRetry={onReload} />
                </div>
            )}

            {current && mode === "cards" && (
                <Progress done={segments} total={total} />
            )}

            {current?.half && mode === "cards" && (
                <HalfTurn
                    {...halfProps(current.half)}
                    onPick={(categoryId) => sortHalf(current.half, categoryId)}
                    canUndo={canUndo}
                    onUndo={undoLast}
                />
            )}

            {top && mode === "cards" && (
                <m.div
                    className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 pt-2.5 pb-3"
                    onPointerDownCapture={() => setNudge(false)}
                    animate={nudge ? { x: [0, 14, -10, 4, 0] } : { x: 0 }}
                    transition={{ duration: nudge ? 0.75 : 0 }}
                    onAnimationComplete={() => setNudge(false)}
                >
                    <SortDeck
                        ref={deckRef}
                        top={deckCard(top)}
                        next={next && behind(next)}
                        blocked={!top.duplicate && Boolean(top.blocker)}
                        saveStamp={saveStamp}
                        discardStamp={top.duplicate ? "DROP NEW" : "DISCARD"}
                        saveLabel={saveLabel}
                        discardLabel={top.duplicate ? "Discard new" : "Discard"}
                        enter={enter}
                        canUndo={canUndo}
                        canEdit={!top.duplicate && !top.payment}
                        onUndo={undoLast}
                        onEdit={() =>
                            setForm({ id: top.item.id, saves: false })
                        }
                        onBlocked={askFor}
                        onCommit={commit}
                    />
                </m.div>
            )}

            {current && mode === "list" && (
                <SortList
                    halves={
                        <HalfList
                            halves={queue.flatMap((e) => e.half ?? [])}
                            today={today}
                            memberId={yours.memberId}
                            members={members}
                            errors={yours.failures}
                            onOpen={openCard}
                            onPickCategory={(id) =>
                                setPicker({ id, saves: true })
                            }
                        />
                    }
                    groups={groups}
                    today={today}
                    categories={categoryById}
                    members={members}
                    errors={failureText}
                    startAt={activeId ?? undefined}
                    onOpen={openCard}
                    onPickCategory={(id) => setPicker({ id, saves: false })}
                    onBlocked={askFor}
                    onKind={answerKind}
                    onCommit={(id, direction) => commit(id, direction, "swipe")}
                    onKeep={keepOne}
                    onKeepBoth={(id) => commit(id, "right", "button")}
                    onDiscardAllNew={() => {
                        const flagged = views.filter((v) => v.duplicate);
                        discard(
                            flagged.map((v) => v.item),
                            "duplicate",
                            `Discarded ${flagged.length} new`,
                            undefined,
                        );
                    }}
                />
            )}

            {!current && (
                <ModalBody className="flex flex-col justify-center">
                    {celebrating || hasToken ? (
                        <EmptyStateCard
                            illustration={
                                <Bubby
                                    size="lg"
                                    decorative
                                    body={myPenguin?.body}
                                    scarf={myPenguin?.scarf}
                                    reaction={celebrating ? "celebrate" : null}
                                />
                            }
                            title="All Sorted"
                            description="New card purchases land here."
                            action={
                                <div className="flex flex-wrap justify-center gap-2">
                                    {canUndo && (
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            onClick={undoLast}
                                        >
                                            Undo Last
                                        </Button>
                                    )}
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
                                </div>
                            }
                        />
                    ) : (
                        <EmptyStateCard
                            icon={
                                <Inbox className="h-5 w-5" strokeWidth={2.5} />
                            }
                            title="No Captures"
                            description="Set up Auto Capture to skip typing."
                            action={
                                <Button
                                    type="button"
                                    variant="primary"
                                    onClick={() => {
                                        onClose();
                                        onSetUp();
                                    }}
                                >
                                    Set Up
                                </Button>
                            }
                        />
                    )}
                </ModalBody>
            )}

            <CategoryPicker
                isOpen={Boolean(picker && (pickerView || pickerHalf))}
                saves={picker?.saves ?? false}
                categories={
                    halfChoices
                        ? [
                              ...halfChoices.categories,
                              ...(halfChoices.buffer
                                  ? [halfChoices.buffer]
                                  : []),
                          ]
                        : filterCategoriesForMember(
                              categories,
                              pickerView?.draft.payerId,
                          )
                }
                selectedId={
                    pickerView?.draft.isGoalSpend
                        ? undefined
                        : pickerView?.draft.categoryId
                }
                onPick={(categoryId) => {
                    if (!picker) return;
                    setPicker(null);
                    if (pickerHalf) sortHalf(pickerHalf, categoryId);
                    else pickCategory(picker.id, categoryId, picker.saves);
                }}
                onCardPayment={
                    pickerView &&
                    canSwitchKind(pickerView.item) &&
                    pickerView.item.currency === "SGD"
                        ? () => {
                              setPicker(null);
                              answerKind(pickerView.item.id, "card_payment");
                          }
                        : undefined
                }
                onClose={() => setPicker(null)}
            />
            <SplitDialog
                isOpen={Boolean(splitView)}
                view={splitView}
                split={(splitId && edits.splits[splitId]) || NO_SPLIT}
                partner={splitView ? partnerOf(splitView.draft.payerId) : null}
                onChange={(split) => splitId && changeSplit(splitId, split)}
                onClose={() => setSplitId(null)}
            />
            <EditAllDialog
                isOpen={Boolean(form && formView)}
                view={formView}
                saves={form?.saves ?? false}
                categories={categories}
                members={members}
                goals={goals}
                paysFor={
                    form &&
                    formView &&
                    canLinkRecurring &&
                    !formView.draft.isGoalSpend && (
                        <PaysForField
                            item={formView.paysFor?.item ?? null}
                            dueOn={formView.paysFor?.dueOn ?? null}
                            amount={
                                convertToSGD(
                                    formView.draft.amount,
                                    formView.draft.currencyCode,
                                    formView.draft.customExchangeRate,
                                ).amountInSGD
                            }
                            date={formView.draft.date}
                            onOpenPicker={() =>
                                setLinking({
                                    id: form.id,
                                    view: "pick",
                                    saves: false,
                                })
                            }
                            onRemove={() => removeRecurring(form.id)}
                        />
                    )
                }
                onChange={(patch) => form && patchDraft(form.id, patch)}
                onSave={() => {
                    if (!form) return;
                    const { id } = form;
                    setForm(null);
                    saveNow(id);
                }}
                onClose={() => setForm(null)}
            />
            {canLinkRecurring && (
                <>
                    <PaysForSheet
                        isOpen={
                            linking?.view === "pick" && Boolean(linkingView)
                        }
                        onClose={() => setLinking(null)}
                        options={
                            linkingView
                                ? payableItems(
                                      recurringItems,
                                      linkingView.draft.date,
                                      linkingView.draft.recurringItemId,
                                  )
                                : []
                        }
                        categories={categories}
                        onPick={(picked) => {
                            if (!linking) return;
                            setLinking(null);
                            pickRecurring(linking.id, picked, linking.saves);
                        }}
                        onCreate={() =>
                            linkingView && createRecurring(linkingView)
                        }
                    />
                    <AddRecurringModal
                        isOpen={
                            linking?.view === "create" && Boolean(linkingView)
                        }
                        onClose={() => setLinking(null)}
                        prefill={newItemPrefill}
                        categories={categories}
                        goals={goals}
                        onSave={async (input) => {
                            if (!linking) return;
                            const created =
                                await addRecurring.mutateAsync(input);
                            setCreatedItem(created);
                            pickRecurring(linking.id, created, false);
                        }}
                    />
                </>
            )}
        </div>
    );
}

/** One segment per item: saved, discarded, then what is left. */
function Progress({
    done,
    total,
}: {
    done: readonly ("saved" | "discarded" | "kept")[];
    total: number;
}) {
    return (
        <div
            role="progressbar"
            aria-label="Sorted"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done.length}
            className="flex shrink-0 gap-1 px-4"
        >
            {total > MAX_SEGMENTS ? (
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-(--border-subtle)">
                    <span
                        className="progress-fill block h-full bg-(--text-ink)"
                        style={{ transform: `scaleX(${done.length / total})` }}
                    />
                </span>
            ) : (
                Array.from({ length: total }, (_, i) => (
                    <span
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${
                            done[i] === "saved"
                                ? "bg-(--tone-ok)"
                                : done[i]
                                  ? "bg-(--tone-over)"
                                  : i === done.length
                                    ? "bg-(--text-ink)"
                                    : "bg-(--border-subtle)"
                        }`}
                    />
                ))
            )}
        </div>
    );
}

export default SortSession;
