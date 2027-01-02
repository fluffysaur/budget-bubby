/**
 * InboxSheet ("Sort Spend"): sort captured purchases as a deck of cards or as
 * a list, without leaving the current page. Swipe right (or ✓) saves, left
 * (or ✕) discards, and every choice can be undone. A swipe that can't save yet
 * asks for what's missing. A card bill payment (#426) marks its statement
 * paid, never an expense, and a spend that looks like one asks first.
 *
 * Keyboard (cards): ← discard, → / Enter save, ↑ / [ and ↓ / ] move between
 * cards, 1-3 pick a category (or answer "Paying a card?"), z undo.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import { useSettings } from "../../hooks/useSettings";
import { useCategoriesQuery } from "../../hooks/finance/categories";
import { useExpensesQuery } from "../../hooks/finance/expenses";
import {
    useRecurringItemsQuery,
    useSpendLinkSupportQuery,
} from "../../hooks/finance/budget";
import { useGoalsQuery } from "../../hooks/finance/goals";
import { useHalvesToSort } from "../../hooks/finance/sharedHalves";
import {
    useCreditCardsQuery,
    useCreditCardStatementsQuery,
} from "../../hooks/finance/cards";
import {
    useCaptureTokensQuery,
    useConfirmedInboxQuery,
    useInboxQuery,
    useMerchantRulesQuery,
} from "../../hooks/finance/inbox";
import { emitAppEvent } from "../../lib/appEvents";
import { shiftIsoDate, toSgtDateTime } from "../../lib/capture/sgTime";
import { addMonths, getTodayDateString } from "../../lib/dateUtils";
import { sectionPagePath } from "../../lib/sectionPaths";
import { AnimatedModal, ModalBody, ModalHeader } from "../ui/AnimatedModal";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { SortCardSkeleton } from "./SortCard";
import {
    EMPTY_SORT_EDITS,
    SortSession,
    type SortEdits,
    type SortSources,
} from "./SortSession";
import type {
    Category,
    CreditCard,
    CreditCardStatement,
    Expense,
    ExpenseFilter,
    InboxItem,
    MerchantRule,
    RecurringItem,
    SavingsGoal,
} from "../../types/finance";

const EMPTY_ITEMS: InboxItem[] = [];
const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_EXPENSES: Expense[] = [];
const EMPTY_RULES: MerchantRule[] = [];
const EMPTY_GOALS: SavingsGoal[] = [];
const EMPTY_CARDS: CreditCard[] = [];
const EMPTY_STATEMENTS: CreditCardStatement[] = [];
const EMPTY_RECURRING: RecurringItem[] = [];

/** Still on its way: a failed or offline query must not hold the sheet up. */
function isArriving(query: {
    isPending: boolean;
    fetchStatus: "fetching" | "paused" | "idle";
}): boolean {
    return query.isPending && query.fetchStatus === "fetching";
}

export interface InboxSheetProps {
    isOpen: boolean;
    onClose: () => void;
}

export function InboxSheet({ isOpen, onClose }: InboxSheetProps) {
    const { openSettings } = useSettings();
    const navigate = useNavigate();
    const { me, members } = useLoggedInMember();
    const inboxQuery = useInboxQuery();
    const { data } = inboxQuery;
    const items = data?.items ?? EMPTY_ITEMS;
    const today = getTodayDateString();
    const recentExpensesFilter = useMemo<ExpenseFilter>(() => {
        const todayMonth = today.slice(0, 7);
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
    }, [today, items]);

    const categoriesQuery = useCategoriesQuery();
    const expensesQuery = useExpensesQuery(recentExpensesFilter, {
        enabled: isOpen,
    });
    const rulesQuery = useMerchantRulesQuery();
    const cardsQuery = useCreditCardsQuery();
    const statementsQuery = useCreditCardStatementsQuery();
    const linkSupportQuery = useSpendLinkSupportQuery({ enabled: isOpen });
    const canLinkRecurring = linkSupportQuery.data === true;
    const recurringQuery = useRecurringItemsQuery({
        enabled: isOpen && canLinkRecurring,
    });
    const { data: goalsData } = useGoalsQuery();
    const { data: tokensData } = useCaptureTokensQuery(me?.id);
    const { data: confirmedData } = useConfirmedInboxQuery({ enabled: isOpen });
    const halvesToSort = useHalvesToSort({ enabled: isOpen });

    const sources: SortSources = {
        items,
        halves: halvesToSort.halves,
        today,
        members,
        categories: categoriesQuery.data ?? EMPTY_CATEGORIES,
        expenses: expensesQuery.data ?? EMPTY_EXPENSES,
        rules: rulesQuery.data ?? EMPTY_RULES,
        goals: goalsData ?? EMPTY_GOALS,
        cards: cardsQuery.data ?? EMPTY_CARDS,
        statements: statementsQuery.data ?? EMPTY_STATEMENTS,
        recurringItems:
            (canLinkRecurring && recurringQuery.data) || EMPTY_RECURRING,
        canLinkRecurring,
        confirmed: confirmedData?.items ?? EMPTY_ITEMS,
        hasToken: (tokensData?.tokens.length ?? 0) > 0,
    };
    // The order is settled once, so wait for what it depends on
    const arriving =
        isArriving(inboxQuery) ||
        halvesToSort.isLoading ||
        isArriving(categoriesQuery) ||
        isArriving(rulesQuery) ||
        isArriving(expensesQuery) ||
        isArriving(cardsQuery) ||
        isArriving(statementsQuery) ||
        isArriving(linkSupportQuery) ||
        isArriving(recurringQuery);
    // Once shown, a refetch must not replace the session and lose its Undo
    const [started, setStarted] = useState(false);
    const isReady = !arriving && Boolean(data);
    if (started !== (isOpen && (started || isReady))) setStarted(!started);

    // Kept here so closing the sheet doesn't lose half-made edits
    const [edits, setEdits] = useState<SortEdits>(EMPTY_SORT_EDITS);

    const openRef = useRef(isOpen);
    useEffect(() => {
        openRef.current = isOpen;
        return () => {
            openRef.current = false;
        };
    }, [isOpen]);
    const isShowing = useCallback(() => openRef.current, []);

    // Celebrations drop onto the header, over Undo: they wait for the sheet
    useEffect(() => {
        if (!isOpen) return;
        emitAppEvent("delight:hold", { held: true });
        return () => emitAppEvent("delight:hold", { held: false });
    }, [isOpen]);

    // Close automatically if the capture inbox migration is not applied
    useEffect(() => {
        if (isOpen && data && !data.available) onClose();
    }, [isOpen, data, onClose]);

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-lg"
            isDrawerOnMobile={true}
            isDirty={false}
            ariaLabel="To Sort"
            className="relative"
        >
            {!started && (arriving || (inboxQuery.isError && !data)) ? (
                <>
                    <ModalHeader title="To Sort" onClose={onClose} />
                    <ModalBody className="flex flex-col">
                        {inboxQuery.isError ? (
                            <QueryErrorAlert
                                error={inboxQuery.error}
                                onRetry={() => void inboxQuery.refetch()}
                            />
                        ) : (
                            <SortCardSkeleton />
                        )}
                    </ModalBody>
                </>
            ) : (
                <SortSession
                    isOpen={isOpen}
                    isShowing={isShowing}
                    sources={sources}
                    edits={edits}
                    onEdits={setEdits}
                    loadError={
                        inboxQuery.isError
                            ? inboxQuery.error
                            : halvesToSort.error
                    }
                    onReload={() => {
                        if (inboxQuery.isError) void inboxQuery.refetch();
                        halvesToSort.retry();
                    }}
                    onClose={onClose}
                    onSetUp={() => openSettings("auto-capture")}
                    onAddCard={() =>
                        navigate(sectionPagePath("accounts", "credit_cards"))
                    }
                />
            )}
        </AnimatedModal>
    );
}

export default InboxSheet;
