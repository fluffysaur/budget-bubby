/**
 * CreditCardTrackerSection Component
 * Full Credit Card Statements & Due Date Tracker:
 * - List configured credit cards (name, bank, last4, statement day, due day, limit, color)
 * - Select month (e.g. '2026-10') to see and log monthly statement balances
 * - Hero: what is still unpaid; one compact tile per card with a 1-tap
 *   Paid / Unpaid button
 * - Each card's statement, settings and actions open in a detail sheet
 */

import { useState, useMemo, type FormEvent } from "react";
import {
    CreditCard as CreditCardIcon,
    Plus,
    Calendar,
    ChevronLeft,
    ChevronRight,
    ReceiptText,
    DollarSign,
} from "lucide-react";
import { Button } from "../ui/Button";
import { Alert } from "../ui/Alert";
import { MetaList } from "../ui/MetaList";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { CurrencyInput } from "../ui/CurrencyInput";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { CreditCardListSkeleton } from "../ui/PageSkeletons";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { ConfirmModal } from "../ui/ConfirmModal";
import { StatementPaidModal } from "./StatementPaidModal";
import { AnimatePresence } from "motion/react";
import { feedback } from "../../lib/delight/feedback";
import { isTouchDevice } from "../../lib/keypad";
import { financeService } from "../../services/financeService";
import {
    getCurrentMonth,
    getTodayDateString,
    formatDisplayMonth,
    formatShortMonth,
    addMonths,
    getDefaultStatementDueDate,
} from "../../lib/dateUtils";
import { useFollowCurrentMonth } from "../../hooks/useCurrentMonth";
import { getTileMonth, useOlderUnpaidBills } from "./useOlderUnpaidBills";
import { CloseCardModal } from "./CloseCardModal";
import { ClosedCards } from "./ClosedCards";
import { OlderUnpaidStatements } from "./OlderUnpaidStatements";
import {
    useCreditCardsQuery,
    useCreditCardStatementsQuery,
    useReopenCreditCardMutation,
} from "../../hooks/finance/cards";
import { useClosingSupportQuery } from "../../hooks/finance/accounts";
import { useInvalidateFinance } from "../../hooks/finance/shared";
import { AddEditCreditCardModal } from "./AddEditCreditCardModal";
import { MarkCardPaidModal } from "./MarkCardPaidModal";
import { CreditCardHero } from "./CreditCardHero";
import { CreditCardTile } from "./CreditCardTile";
import { CreditCardDetailSheet } from "./CreditCardDetailSheet";
import { getRelativeDueLabel, type CreditCardEntry } from "./creditCardEntry";
import { isCardClosed } from "../../lib/closing";
import { getCardCycle, type CardCycle } from "../../lib/creditCardCycles";
import type {
    CreditCard,
    CreditCardStatement,
    HouseholdMember,
    UpsertCreditCardStatementInput,
} from "../../types/finance";

// eslint-disable-next-line react-refresh/only-export-components
export { getRelativeDueLabel };

export interface CreditCardTrackerSectionProps {
    members: HouseholdMember[];
    perspective?: string;
    activeMemberId?: string;
    className?: string;
}

export function CreditCardTrackerSection({
    members = [],
    perspective = "household",
    activeMemberId,
    className = "",
}: CreditCardTrackerSectionProps) {
    const { invalidateCreditCards } = useInvalidateFinance();

    const [viewMode, setViewMode] = useState<"active" | "month">("active");
    const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonth);
    useFollowCurrentMonth(selectedMonth, setSelectedMonth);

    const {
        data: cardsData,
        isLoading: cardsLoading,
        isError: cardsError,
        error: cardsErrorObj,
        refetch: refetchCards,
    } = useCreditCardsQuery();
    const {
        data: statementsData,
        isLoading: statementsLoading,
        isPlaceholderData: statementsPlaceholder,
        isError: statementsError,
        error: statementsErrorObj,
        refetch: refetchStatements,
    } = useCreditCardStatementsQuery();

    const cards = useMemo(() => cardsData || [], [cardsData]);
    const statements = useMemo(() => statementsData || [], [statementsData]);
    const isLoading =
        (cardsLoading && !cardsData) || (statementsLoading && !statementsData);

    // The card whose detail sheet is open
    const [openCardId, setOpenCardId] = useState<string | null>(null);

    // Card modal states
    const [isAddEditCardOpen, setIsAddEditCardOpen] = useState<boolean>(false);
    const [cardToEdit, setCardToEdit] = useState<CreditCard | null>(null);

    // Statement modal states
    const [isLogStatementOpen, setIsLogStatementOpen] =
        useState<boolean>(false);
    const [statementCard, setStatementCard] = useState<CreditCard | null>(null);
    const [statementMonth, setStatementMonth] =
        useState<string>(getCurrentMonth);
    const [existingStatement, setExistingStatement] =
        useState<CreditCardStatement | null>(null);
    const [stmtAmountInput, setStmtAmountInput] = useState<string>("");
    const [stmtDueDateInput, setStmtDueDateInput] = useState<string>("");
    const [stmtNotesInput, setStmtNotesInput] = useState<string>("");
    const [stmtError, setStmtError] = useState<string | null>(null);
    const [isSavingStmt, setIsSavingStmt] = useState<boolean>(false);

    // Mark Paid modal (cycles with no logged statement)
    const [cycleToPay, setCycleToPay] = useState<CardCycle | null>(null);

    // Delete card confirmation
    const [cardToDelete, setCardToDelete] = useState<CreditCard | null>(null);

    // Toggle paid error state
    const [toggleError, setToggleError] = useState<string | null>(null);
    const [stmtToPay, setStmtToPay] = useState<CreditCardStatement | null>(
        null,
    );

    const canClose = useClosingSupportQuery().data === true;
    const reopenCard = useReopenCreditCardMutation();
    const [cardToCloseId, setCardToCloseId] = useState<string | null>(null);
    const cardToClose = cards.find((c) => c.id === cardToCloseId) ?? null;

    // Filter cards by perspective
    const filteredCards = useMemo(() => {
        if (perspective === "household") return cards;
        if (!activeMemberId) return [];
        return cards.filter(
            (c) => !c.owner_id || c.owner_id === activeMemberId,
        );
    }, [cards, perspective, activeMemberId]);

    // Map `${card_id}:${month}` to statement
    const statementByKey = useMemo(() => {
        const map = new Map<string, CreditCardStatement>();
        for (const stmt of statements) {
            map.set(`${stmt.card_id}:${stmt.month}`, stmt);
        }
        return map;
    }, [statements]);

    const todayStr = getTodayDateString();

    const cardEntries = useMemo<CreditCardEntry[]>(() => {
        // A closed card stays while it owes money, and in the past months it
        // has a statement for
        const shown = filteredCards.flatMap((card) => {
            const cardMonth =
                viewMode === "active"
                    ? getTileMonth(card, statements, todayStr)
                    : !isCardClosed(card) ||
                        statementByKey.has(`${card.id}:${selectedMonth}`)
                      ? selectedMonth
                      : null;
            return cardMonth ? [{ card, cardMonth }] : [];
        });
        // Open cards first
        shown.sort(
            (a, b) =>
                Number(isCardClosed(a.card)) - Number(isCardClosed(b.card)),
        );
        return shown.map(({ card, cardMonth }) => {
            const stmt = statementByKey.get(`${card.id}:${cardMonth}`);
            // No logged statement: show dates computed from card config
            const pendingCycle = stmt
                ? null
                : getCardCycle(card, cardMonth, null, todayStr);
            const status = stmt
                ? getRelativeDueLabel(stmt.due_date, stmt.is_paid, stmt.paid_at)
                : getRelativeDueLabel(pendingCycle!.dueDate, false);
            return { card, cardMonth, stmt, pendingCycle, status };
        });
    }, [
        filteredCards,
        statements,
        viewMode,
        todayStr,
        selectedMonth,
        statementByKey,
    ]);

    // Unpaid bills from before the latest statement; month view has its own
    const allOlderUnpaid = useOlderUnpaidBills(
        filteredCards,
        statements,
        todayStr,
    );
    const isActiveView = viewMode === "active";

    // Financial Summaries for the active/selected view
    const { totalBillDue, totalPaid, totalUnpaid } = useMemo(() => {
        let dueSum = 0;
        let paidSum = 0;
        let unpaidSum = 0;

        for (const { statement } of isActiveView ? allOlderUnpaid : []) {
            dueSum += statement.statement_amount;
            unpaidSum += statement.statement_amount;
        }
        for (const { stmt } of cardEntries) {
            if (stmt) {
                dueSum += stmt.statement_amount;
                if (stmt.is_paid) {
                    paidSum += stmt.statement_amount;
                } else {
                    unpaidSum += stmt.statement_amount;
                }
            }
        }

        return {
            totalBillDue: Math.round(dueSum * 100) / 100,
            totalPaid: Math.round(paidSum * 100) / 100,
            totalUnpaid: Math.round(unpaidSum * 100) / 100,
        };
    }, [cardEntries, isActiveView, allOlderUnpaid]);

    // Looked up so a save updates the open sheet, and a delete closes it
    const openEntry =
        cardEntries.find((entry) => entry.card.id === openCardId) ?? null;

    const openCardModal = (card: CreditCard | null) => {
        setCardToEdit(card);
        setIsAddEditCardOpen(true);
    };

    // Save paid state. amountPaid null = full payment (or unpaid).
    const savePaidState = async (
        stmt: CreditCardStatement,
        nextPaid: boolean,
        amountPaid: number | null,
    ) => {
        const input: UpsertCreditCardStatementInput = {
            card_id: stmt.card_id,
            month: stmt.month,
            statement_amount: stmt.statement_amount,
            due_date: stmt.due_date,
            is_paid: nextPaid,
            paid_at: nextPaid ? new Date().toISOString() : null,
            amount_paid: nextPaid ? amountPaid : null,
            notes: stmt.notes,
        };
        await financeService.upsertCreditCardStatement(input);
        if (nextPaid) {
            feedback.milestone("bill-paid", {
                dedupeKey: `bill-paid:${stmt.card_id}:${stmt.month}`,
            });
        }
        invalidateCreditCards();
    };

    // Unpaid -> opens the paid modal (full / partial). Paid -> unpaid in 1 tap.
    const handleTogglePaid = async (stmt: CreditCardStatement) => {
        setToggleError(null);
        if (!stmt.is_paid) {
            setStmtToPay(stmt);
            return;
        }
        try {
            await savePaidState(stmt, false, null);
        } catch (err) {
            console.error("Failed to toggle statement paid status:", err);
            setToggleError(
                "Failed to update statement paid status. Please try again.",
            );
        }
    };

    // Open Log/Edit Statement Modal
    const handleOpenLogStatement = (card: CreditCard, month: string) => {
        const stmt = statementByKey.get(`${card.id}:${month}`);
        setStatementCard(card);
        setStatementMonth(month);
        setExistingStatement(stmt || null);
        if (stmt) {
            setStmtAmountInput(String(stmt.statement_amount));
            setStmtDueDateInput(stmt.due_date);
            setStmtNotesInput(stmt.notes || "");
        } else {
            setStmtAmountInput("");
            setStmtDueDateInput(
                getDefaultStatementDueDate(
                    month,
                    card.due_day || 5,
                    card.billing_day,
                ),
            );
            setStmtNotesInput("");
        }
        setStmtError(null);
        setIsLogStatementOpen(true);
    };

    const handleSaveStatement = async (e: FormEvent) => {
        e.preventDefault();
        if (!statementCard) return;
        setStmtError(null);

        const amount = parseFloat(stmtAmountInput);
        if (isNaN(amount) || amount < 0) {
            setStmtError("Enter an amount");
            return;
        }

        if (!stmtDueDateInput) {
            setStmtError("Please choose a due date");
            return;
        }

        try {
            setIsSavingStmt(true);
            await financeService.upsertCreditCardStatement({
                card_id: statementCard.id,
                month: statementMonth,
                statement_amount: Math.round(amount * 100) / 100,
                due_date: stmtDueDateInput,
                notes: stmtNotesInput.trim() ? stmtNotesInput.trim() : null,
                is_paid: existingStatement ? existingStatement.is_paid : false,
                paid_at: existingStatement ? existingStatement.paid_at : null,
                amount_paid: existingStatement
                    ? existingStatement.amount_paid
                    : null,
            });
            feedback.routine("save");
            invalidateCreditCards();
            setIsLogStatementOpen(false);
        } catch (err: unknown) {
            setStmtError(
                err instanceof Error ? err.message : "Failed to save statement",
            );
        } finally {
            setIsSavingStmt(false);
        }
    };

    const handleDeleteCard = async (cardId: string) => {
        await financeService.deleteCreditCard(cardId);
        feedback.routine("delete");
        setCardToDelete(null);
        invalidateCreditCards();
    };

    return (
        <div
            className={`space-y-5 ${className}`}
            data-testid="credit-card-tracker-section"
        >
            {(cardsError || statementsError) && (
                <QueryErrorAlert
                    error={cardsErrorObj ?? statementsErrorObj}
                    onRetry={() => {
                        if (cardsError) void refetchCards();
                        if (statementsError) void refetchStatements();
                    }}
                />
            )}

            {isActiveView && (
                <OlderUnpaidStatements
                    bills={allOlderUnpaid}
                    onPay={(stmt) => void handleTogglePaid(stmt)}
                    onEdit={handleOpenLogStatement}
                />
            )}

            {toggleError && (
                <Alert variant="danger" onClose={() => setToggleError(null)}>
                    {toggleError}
                </Alert>
            )}

            {/* Hero (dimmed during month switch, like the listing). Hidden if
                statements failed to load: S$0.00 unpaid would be wrong. */}
            {(!cardsError || Boolean(cardsData)) &&
                (!statementsError || Boolean(statementsData)) &&
                (isLoading ||
                    cardEntries.length > 0 ||
                    (isActiveView && allOlderUnpaid.length > 0)) && (
                    <div
                        className={
                            statementsPlaceholder
                                ? "opacity-60 transition-opacity"
                                : "transition-opacity"
                        }
                    >
                        <CreditCardHero
                            loading={isLoading}
                            billed={totalBillDue}
                            paid={totalPaid}
                            unpaid={totalUnpaid}
                            cardCount={cardEntries.length}
                            label={
                                viewMode === "active"
                                    ? "Unpaid"
                                    : `Unpaid for ${formatShortMonth(selectedMonth)}`
                            }
                        />
                    </div>
                )}

            {/* Month Navigation & Add Card Action */}
            <div
                className="flex flex-wrap items-center justify-between gap-2"
                data-testid="credit-card-header-actions"
            >
                {/* Cycle / Month Stepper */}
                <div className="flex min-w-fit flex-1 sm:flex-none items-center justify-between gap-1 rounded-full bg-(--control)">
                    <button
                        type="button"
                        aria-label="Previous Month"
                        onClick={() => {
                            setToggleError(null);
                            if (viewMode === "active") {
                                setSelectedMonth(getCurrentMonth());
                                setViewMode("month");
                            } else {
                                setSelectedMonth((m) => addMonths(m, -1));
                            }
                        }}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-(--text-ink) hover:bg-(--pastel-butter-light) transition-press active:scale-[0.94] cursor-pointer"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div
                        data-testid="credit-card-period-label"
                        className="whitespace-nowrap px-1 text-sm font-num font-bold text-(--text-ink) sm:min-w-28 text-center"
                    >
                        {viewMode === "active"
                            ? "Current"
                            : formatDisplayMonth(selectedMonth)}
                    </div>
                    <button
                        type="button"
                        aria-label="Next Month"
                        disabled={viewMode === "active"}
                        onClick={() => {
                            setToggleError(null);
                            const currentCal = getCurrentMonth();
                            const next = addMonths(selectedMonth, 1);
                            if (next > currentCal) {
                                setViewMode("active");
                            } else {
                                setSelectedMonth(next);
                            }
                        }}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-(--text-ink) hover:bg-(--pastel-butter-light) disabled:opacity-40 disabled:pointer-events-none transition-press active:scale-[0.94] cursor-pointer"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </div>

                <Button
                    variant="secondary"
                    size="sm"
                    aria-label="Add Credit Card"
                    className="shrink-0 justify-center whitespace-nowrap"
                    leftIcon={<Plus className="h-4 w-4 stroke-3" />}
                    onClick={() => openCardModal(null)}
                >
                    Add Card
                </Button>
            </div>

            {/* Card Listing (dimmed during month switch) */}
            {(!cardsError || Boolean(cardsData)) && (
                <div
                    className={
                        statementsPlaceholder
                            ? "space-y-4 opacity-60 transition-opacity"
                            : "space-y-4 transition-opacity"
                    }
                >
                    {isLoading ? (
                        <CreditCardListSkeleton />
                    ) : cardEntries.length === 0 ? (
                        <Card className="flex flex-col items-center text-center">
                            <CreditCardIcon className="h-10 w-10 text-(--text-faint) mb-3" />
                            <h3 className="text-sm font-bold text-(--text-ink)">
                                No Cards
                            </h3>
                            <p className="text-xs text-(--text-muted) max-w-sm mt-1">
                                Add a card to track statements.
                            </p>
                            <Button
                                variant="primary"
                                size="md"
                                className="mt-4"
                                leftIcon={<Plus className="h-4 w-4" />}
                                onClick={() => openCardModal(null)}
                            >
                                Add Card
                            </Button>
                        </Card>
                    ) : (
                        <div
                            className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-3"
                            data-testid="credit-card-list"
                        >
                            <AnimatePresence initial={false}>
                                {cardEntries.map((entry) => (
                                    <CreditCardTile
                                        key={entry.card.id}
                                        entry={entry}
                                        members={members}
                                        onOpen={() =>
                                            setOpenCardId(entry.card.id)
                                        }
                                        onPay={() => {
                                            if (entry.stmt) {
                                                void handleTogglePaid(
                                                    entry.stmt,
                                                );
                                            } else {
                                                setCycleToPay(
                                                    entry.pendingCycle,
                                                );
                                            }
                                        }}
                                    />
                                ))}
                            </AnimatePresence>
                        </div>
                    )}
                </div>
            )}

            {canClose && isActiveView && (
                <ClosedCards
                    cards={filteredCards}
                    statements={statements}
                    onLogStatement={handleOpenLogStatement}
                />
            )}

            <CreditCardDetailSheet
                entry={openEntry}
                members={members}
                onClose={() => setOpenCardId(null)}
                onEditStatement={({ card, cardMonth }) =>
                    handleOpenLogStatement(card, cardMonth)
                }
                onEditCard={({ card }) => openCardModal(card)}
                onDeleteCard={({ card }) => setCardToDelete(card)}
                onReopenCard={({ card }) => {
                    setToggleError(null);
                    setOpenCardId(null);
                    reopenCard.mutate(card.id, {
                        onError: () =>
                            setToggleError(
                                "Couldn't reopen it. Nothing changed. Try again.",
                            ),
                    });
                }}
            />

            {/* Add / Edit Card Modal */}
            <AddEditCreditCardModal
                isOpen={isAddEditCardOpen}
                onClose={() => setIsAddEditCardOpen(false)}
                card={cardToEdit}
                members={members}
                defaultOwnerId={activeMemberId}
                onCardSaved={invalidateCreditCards}
                onDelete={(card) => {
                    setIsAddEditCardOpen(false);
                    setCardToDelete(card);
                }}
                onCloseCard={
                    canClose
                        ? (card) => {
                              setIsAddEditCardOpen(false);
                              setOpenCardId(null);
                              setCardToCloseId(card.id);
                          }
                        : undefined
                }
            />

            <CloseCardModal
                card={cardToClose}
                statements={statements}
                onClose={() => setCardToCloseId(null)}
                onLogStatement={handleOpenLogStatement}
            />

            {/* Log / Edit Statement Modal */}
            <AnimatedModal
                isOpen={isLogStatementOpen}
                onClose={() => setIsLogStatementOpen(false)}
                maxWidth="max-w-md"
            >
                <form
                    onSubmit={handleSaveStatement}
                    className="flex flex-col min-h-0 flex-1 overflow-hidden"
                >
                    <ModalHeader
                        title={
                            existingStatement
                                ? "Edit Statement"
                                : "Log Monthly Statement"
                        }
                        subtitle={
                            <MetaList
                                items={[
                                    statementCard?.name,
                                    formatDisplayMonth(statementMonth),
                                ]}
                            />
                        }
                        icon={
                            <ReceiptText
                                className="h-5 w-5"
                                strokeWidth={2.5}
                            />
                        }
                        iconBgColor="bg-(--pastel-lilac)"
                        onClose={() => setIsLogStatementOpen(false)}
                    />

                    <ModalBody className="p-5 space-y-4">
                        {stmtError && (
                            <Alert variant="danger">{stmtError}</Alert>
                        )}

                        <CurrencyInput
                            id="stmt-amount"
                            entry="cents"
                            label={
                                <span className="flex items-center gap-1">
                                    <DollarSign className="h-3.5 w-3.5" />
                                    <span>Balance *</span>
                                </span>
                            }
                            value={stmtAmountInput}
                            onValueChange={setStmtAmountInput}
                            required
                            autoFocus={!isTouchDevice()}
                        />

                        <Input
                            id="stmt-due-date"
                            label={
                                <span className="flex items-center gap-1">
                                    <Calendar className="h-3.5 w-3.5" />
                                    <span>Payment Due Date *</span>
                                </span>
                            }
                            type="date"
                            value={stmtDueDateInput}
                            onChange={(e) =>
                                setStmtDueDateInput(e.target.value)
                            }
                            required
                        />

                        <Input
                            id="stmt-notes"
                            label="Notes"
                            type="text"
                            value={stmtNotesInput}
                            onChange={(e) => setStmtNotesInput(e.target.value)}
                            placeholder="e.g. Miles & dining, Shopee rebate"
                        />
                    </ModalBody>

                    <ModalFooter className="justify-end gap-2">
                        <Button
                            variant="secondary"
                            type="button"
                            onClick={() => setIsLogStatementOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="primary"
                            type="submit"
                            disabled={isSavingStmt}
                        >
                            {isSavingStmt ? "Saving..." : "Save Statement"}
                        </Button>
                    </ModalFooter>
                </form>
            </AnimatedModal>

            <StatementPaidModal
                statement={stmtToPay}
                cardName={
                    cards.find((c) => c.id === stmtToPay?.card_id)?.name ?? ""
                }
                onClose={() => setStmtToPay(null)}
                onConfirm={(amountPaid) =>
                    savePaidState(stmtToPay!, true, amountPaid)
                }
            />

            <MarkCardPaidModal
                cycle={cycleToPay}
                onClose={() => setCycleToPay(null)}
                onPaid={invalidateCreditCards}
            />

            {/* Delete Card Confirmation Modal */}
            {cardToDelete && (
                <ConfirmModal
                    isOpen={true}
                    onClose={() => setCardToDelete(null)}
                    onConfirm={() => handleDeleteCard(cardToDelete.id)}
                    title={`Delete ${cardToDelete.name}?`}
                    confirmLabel="Delete"
                    cancelLabel={
                        canClose && !isCardClosed(cardToDelete)
                            ? "Close Instead"
                            : "Cancel"
                    }
                    onCancel={() => {
                        if (canClose && !isCardClosed(cardToDelete)) {
                            setOpenCardId(null);
                            setCardToCloseId(cardToDelete.id);
                        }
                        setCardToDelete(null);
                    }}
                    variant="danger"
                    maxWidth="max-w-sm"
                >
                    <Alert variant="danger" title="Past net worth will change">
                        This removes its whole statement history.
                        {canClose &&
                            !isCardClosed(cardToDelete) &&
                            " If you closed it at the bank, use Close."}
                    </Alert>
                </ConfirmModal>
            )}
        </div>
    );
}
