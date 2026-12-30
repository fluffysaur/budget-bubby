/**
 * CreditCardTrackerSection Component
 * Full Credit Card Statements & Due Date Tracker:
 * - List configured credit cards (name, bank, last4, statement day, due day, limit, color)
 * - Select month (e.g. '2026-10') to see and log monthly statement balances
 * - Statement status: statement amount, due date ('In 4 days' or 'Overdue 2 days'), and 1-tap Paid / Unpaid toggle with timestamp
 * - Summary cards: Total CC Bill Due this Month, Total Paid, Total Unpaid
 * - Add / Edit Credit Card modal to configure new cards or update billing/due days
 */

import { useState, useMemo, type FormEvent } from "react";
import {
    CreditCard as CreditCardIcon,
    Plus,
    Calendar,
    CheckCircle2,
    AlertTriangle,
    Pencil,
    ChevronLeft,
    ChevronRight,
    ReceiptText,
    DollarSign,
    FileCheck2,
} from "lucide-react";
import { Button } from "../ui/Button";
import { Alert } from "../ui/Alert";
import { Input } from "../ui/Input";
import { CurrencyInput } from "../ui/CurrencyInput";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { StatCard } from "../ui/StatCard";
import { CreditCardListSkeleton } from "../ui/PageSkeletons";
import { TruncatedText } from "../ui/TruncatedText";
import { Badge } from "../ui/Badge";
import { MeterBar } from "../ui/MeterBar";
import { AvatarDot } from "../ui/AvatarDot";
import { CalendarStrip } from "../ui/CalendarStrip";
import { StackedBar } from "../ui/StackedBar";
import { StatRow } from "../ui/StatRow";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { ConfirmModal } from "../ui/ConfirmModal";
import { StatementPaidModal } from "./StatementPaidModal";
import { isPartialPayment } from "../../lib/creditCardPayments";
import { m, AnimatePresence } from "motion/react";
import { feedback } from "../../lib/delight/feedback";
import { collapse, listItem } from "../../lib/motion";
import { financeService } from "../../services/financeService";
import { formatSGD, formatSGDEstimate } from "../../lib/currency";
import {
    getCurrentMonth,
    formatCountdown,
    getTodayDateString,
    formatDisplayMonth,
    formatShortMonth,
    formatDisplayDate,
    addMonths,
    ordinal,
    getDefaultStatementDueDate,
} from "../../lib/dateUtils";
import { useFollowCurrentMonth } from "../../hooks/useCurrentMonth";
import {
    useCreditCardsQuery,
    useCreditCardStatementsQuery,
} from "../../hooks/finance/cards";
import { useInvalidateFinance } from "../../hooks/finance/shared";
import { AddEditCreditCardModal } from "./AddEditCreditCardModal";
import { MarkCardPaidModal } from "./MarkCardPaidModal";
import {
    buildActiveCardsSummary,
    getCardCycle,
    type CardCycle,
} from "../../lib/creditCardCycles";
import type {
    CreditCard,
    CreditCardStatement,
    HouseholdMember,
    UpsertCreditCardStatementInput,
} from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { useMoneyMask } from "../../hooks/useMoneyMask";

export interface CreditCardTrackerSectionProps {
    members: HouseholdMember[];
    perspective?: string;
    activeMemberId?: string;
    className?: string;
}

// eslint-disable-next-line react-refresh/only-export-components
export function getRelativeDueLabel(
    dueDateStr: string,
    isPaid: boolean,
    paidAt?: string | null,
): {
    label: string;
    isOverdue: boolean;
    isDueToday: boolean;
    daysDiff: number;
} {
    if (isPaid) {
        const formatted = paidAt ? formatDisplayDate(paidAt.slice(0, 10)) : "";
        return {
            label: formatted ? `Paid on ${formatted}` : "Paid",
            isOverdue: false,
            isDueToday: false,
            daysDiff: 0,
        };
    }

    const todayStr = getTodayDateString();
    const todayParts = todayStr.split("-").map(Number);
    const dueParts = dueDateStr.split("-").map(Number);
    const today = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]);
    const due = new Date(dueParts[0], dueParts[1] - 1, dueParts[2]);

    const diffMs = due.getTime() - today.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
        return {
            label: formatCountdown(diffDays),
            isOverdue: true,
            isDueToday: false,
            daysDiff: diffDays,
        };
    } else if (diffDays === 0) {
        return {
            label: formatCountdown(0),
            isOverdue: false,
            isDueToday: true,
            daysDiff: 0,
        };
    } else {
        return {
            label: formatCountdown(diffDays),
            isOverdue: false,
            isDueToday: false,
            daysDiff: diffDays,
        };
    }
}

export function CreditCardTrackerSection({
    members = [],
    perspective = "household",
    activeMemberId,
    className = "",
}: CreditCardTrackerSectionProps) {
    const mask = useMoneyMask();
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

    const activeSummary = useMemo(
        () => buildActiveCardsSummary(filteredCards, statements, todayStr),
        [filteredCards, statements, todayStr],
    );

    const cardEntries = useMemo(() => {
        if (viewMode === "active") {
            return activeSummary.entries.map(
                ({
                    card,
                    latestMonth,
                    latestStatement,
                    otherUnpaidStatements,
                }) => ({
                    card,
                    cardMonth: latestMonth,
                    stmt: latestStatement ?? undefined,
                    otherUnpaidStatements,
                }),
            );
        }
        return filteredCards.map((card) => ({
            card,
            cardMonth: selectedMonth,
            stmt: statementByKey.get(`${card.id}:${selectedMonth}`),
            otherUnpaidStatements: [] as CreditCardStatement[],
        }));
    }, [viewMode, activeSummary, filteredCards, selectedMonth, statementByKey]);

    // Financial Summaries for the active/selected view
    const { totalBillDue, totalPaid, totalUnpaid } = useMemo(() => {
        if (viewMode === "active") {
            return {
                totalBillDue: activeSummary.totalDue,
                totalPaid: activeSummary.totalPaid,
                totalUnpaid: activeSummary.totalUnpaid,
            };
        }

        let dueSum = 0;
        let paidSum = 0;
        let unpaidSum = 0;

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
    }, [viewMode, activeSummary, cardEntries]);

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
            {/* Month Navigation & Add Card Action */}
            <div className="p-4 rounded-2xl bg-(--bg-card) border-2 border-(--border-ink) shadow-cute">
                <div
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    data-testid="credit-card-header-actions"
                >
                    {/* Cycle / Month Stepper */}
                    <div className="flex w-full sm:w-auto items-center justify-between gap-1 rounded-xl border border-(--border-ink) bg-(--bg-canvas) p-1 shadow-cute-sm">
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
                            className="relative flex h-7 w-7 items-center justify-center rounded-lg after:absolute after:-inset-2 after:content-[''] text-(--text-ink) hover:bg-(--pastel-butter-light) transition-colors cursor-pointer"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <div
                            data-testid="credit-card-period-label"
                            className="px-2 text-xs font-mono-num font-bold text-(--text-ink) min-w-24 text-center"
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
                            className="relative flex h-7 w-7 items-center justify-center rounded-lg after:absolute after:-inset-2 after:content-[''] text-(--text-ink) hover:bg-(--pastel-butter-light) disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>

                    <Button
                        variant="primary"
                        size="sm"
                        aria-label="Add Credit Card"
                        className="w-full sm:w-auto min-h-11 sm:min-h-0 justify-center"
                        leftIcon={<Plus className="h-4 w-4 stroke-3" />}
                        onClick={() => {
                            setCardToEdit(null);
                            setIsAddEditCardOpen(true);
                        }}
                    >
                        Add Card
                    </Button>
                </div>
            </div>

            {(cardsError || statementsError) && (
                <QueryErrorAlert
                    error={cardsErrorObj ?? statementsErrorObj}
                    onRetry={() => {
                        if (cardsError) void refetchCards();
                        if (statementsError) void refetchStatements();
                    }}
                />
            )}

            {toggleError && (
                <Alert variant="danger" onClose={() => setToggleError(null)}>
                    {toggleError}
                </Alert>
            )}

            {/* 3 Summary Cards & Card Listing (dimmed during month switch) */}
            {(!cardsError || Boolean(cardsData)) && (
                <div
                    className={
                        statementsPlaceholder
                            ? "space-y-4 opacity-60 transition-opacity"
                            : "space-y-4 transition-opacity"
                    }
                >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <StatCard
                            title="Due"
                            loading={isLoading}
                            value={formatSGD(totalBillDue)}
                            subtitle={`${filteredCards.length} card${filteredCards.length === 1 ? "" : "s"}`}
                            icon={<ReceiptText className="h-4 w-4" />}
                            tone="lilac"
                            footer={
                                totalBillDue > 0 ? (
                                    <StackedBar
                                        segments={[
                                            {
                                                id: "paid",
                                                label: "Paid",
                                                value: totalPaid,
                                                tooltip: mask(
                                                    `Paid: ${formatSGD(totalPaid)}`,
                                                ),
                                                tone: "ok",
                                            },
                                            {
                                                id: "unpaid",
                                                label: "Unpaid",
                                                value: totalUnpaid,
                                                tooltip: mask(
                                                    `Unpaid: ${formatSGD(totalUnpaid)}`,
                                                ),
                                                tone: "near",
                                            },
                                        ]}
                                        size="xs"
                                        ariaLabel={mask(
                                            `Paid ${formatSGD(totalPaid)}, Unpaid ${formatSGD(totalUnpaid)}`,
                                        )}
                                    />
                                ) : undefined
                            }
                        />

                        <StatCard
                            title="Paid"
                            loading={isLoading}
                            value={formatSGD(totalPaid)}
                            icon={<FileCheck2 className="h-4 w-4" />}
                            tone="ok"
                        />

                        <StatCard
                            title="Unpaid"
                            loading={isLoading}
                            value={formatSGD(totalUnpaid)}
                            subtitle={totalUnpaid > 0 ? "Pending" : "All paid"}
                            icon={<AlertTriangle className="h-4 w-4" />}
                            tone={totalUnpaid > 0 ? "near" : "ok"}
                        />
                    </div>

                    {/* Card Listing */}
                    {isLoading ? (
                        <CreditCardListSkeleton />
                    ) : filteredCards.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
                            <CreditCardIcon className="h-10 w-10 text-(--text-faint) mb-3" />
                            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                                No Cards
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-(--text-faint) max-w-sm mt-1">
                                Add a card to track statements.
                            </p>
                            <Button
                                variant="primary"
                                size="sm"
                                className="mt-4"
                                leftIcon={<Plus className="h-4 w-4" />}
                                onClick={() => {
                                    setCardToEdit(null);
                                    setIsAddEditCardOpen(true);
                                }}
                            >
                                Add Card
                            </Button>
                        </div>
                    ) : (
                        <div
                            className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-4"
                            data-testid="credit-card-list"
                        >
                            <AnimatePresence initial={false}>
                                {cardEntries.map(
                                    ({
                                        card,
                                        cardMonth,
                                        stmt,
                                        otherUnpaidStatements,
                                    }) => {
                                        const owner = members.find(
                                            (m) => m.id === card.owner_id,
                                        );
                                        const dueStatus = stmt
                                            ? getRelativeDueLabel(
                                                  stmt.due_date,
                                                  stmt.is_paid,
                                                  stmt.paid_at,
                                              )
                                            : null;
                                        // No logged statement: show dates computed from card config
                                        const pendingCycle = stmt
                                            ? null
                                            : getCardCycle(
                                                  card,
                                                  cardMonth,
                                                  null,
                                                  todayStr,
                                              );
                                        const pendingStatus = pendingCycle
                                            ? getRelativeDueLabel(
                                                  pendingCycle.dueDate,
                                                  false,
                                              )
                                            : null;

                                        return (
                                            <m.div
                                                key={card.id}
                                                data-testid={`credit-card-card-${card.id}`}
                                                {...listItem}
                                                className="flex flex-col justify-between rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-5 shadow-cute-sm hover:shadow-cute transition-press relative overflow-hidden"
                                            >
                                                {/* Color Top Stripe */}
                                                <div
                                                    className="absolute top-0 left-0 right-0 h-1.5"
                                                    style={{
                                                        backgroundColor:
                                                            card.color ||
                                                            "#dfc2ff",
                                                    }}
                                                />

                                                <div>
                                                    {/* Card Header */}
                                                    <div className="flex items-start justify-between gap-2 mt-1">
                                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                            <div
                                                                className="flex h-10 w-10 items-center justify-center rounded-xl text-white font-black text-xs shadow-cute-sm shrink-0 border border-(--border-ink)"
                                                                style={{
                                                                    backgroundColor:
                                                                        card.color ||
                                                                        "#dfc2ff",
                                                                }}
                                                            >
                                                                {card.bank.slice(
                                                                    0,
                                                                    4,
                                                                )}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <h4 className="font-display font-black text-sm text-(--text-ink) truncate">
                                                                    <TruncatedText
                                                                        text={
                                                                            card.name
                                                                        }
                                                                    />
                                                                </h4>
                                                                <div className="flex items-center gap-2 text-xs text-(--text-muted) mt-0.5 min-w-0">
                                                                    {card.last4 && (
                                                                        <span className="font-mono-num font-bold text-xs bg-(--bg-canvas) text-(--text-ink) border border-(--border-ink) px-1.5 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                                                                            ••••{" "}
                                                                            {
                                                                                card.last4
                                                                            }
                                                                        </span>
                                                                    )}
                                                                    <span className="font-semibold truncate min-w-0">
                                                                        {
                                                                            card.bank
                                                                        }
                                                                    </span>
                                                                    {owner && (
                                                                        <div className="inline-flex items-center gap-1 min-w-0">
                                                                            <AvatarDot
                                                                                name={
                                                                                    owner.display_name
                                                                                }
                                                                                avatarUrl={
                                                                                    owner.avatar_url
                                                                                }
                                                                                member={
                                                                                    owner
                                                                                }
                                                                                members={
                                                                                    members
                                                                                }
                                                                                size="xs"
                                                                                decorative
                                                                            />
                                                                            <span className="font-semibold truncate whitespace-nowrap min-w-0">
                                                                                {
                                                                                    owner.display_name
                                                                                }
                                                                            </span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <button
                                                                type="button"
                                                                aria-label={`Edit ${card.name}`}
                                                                onClick={() => {
                                                                    setCardToEdit(
                                                                        card,
                                                                    );
                                                                    setIsAddEditCardOpen(
                                                                        true,
                                                                    );
                                                                }}
                                                                className="relative flex h-7 w-7 items-center justify-center rounded-lg after:absolute after:-inset-2.5 after:content-[''] border border-(--border-ink) text-(--text-ink) hover:bg-(--pastel-butter-light) shadow-cute-sm active:translate-x-0.5 active:translate-y-0.5 transition-colors cursor-pointer"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Card Configuration Specs as Icon Rows */}
                                                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-(--text-muted) border-t border-(--border-subtle) pt-2.5">
                                                        <StatRow
                                                            icon={
                                                                <ReceiptText className="h-3.5 w-3.5" />
                                                            }
                                                            label="Statement Day"
                                                            value={ordinal(
                                                                card.billing_day,
                                                            )}
                                                            showLabel
                                                        />
                                                        <StatRow
                                                            icon={
                                                                <Calendar className="h-3.5 w-3.5" />
                                                            }
                                                            label="Due Day"
                                                            value={ordinal(
                                                                card.due_day,
                                                            )}
                                                            showLabel
                                                        />
                                                        <span className="font-mono-num font-medium text-[11px]">
                                                            {card.credit_limit
                                                                ? mask(
                                                                      `Limit ${formatSGDEstimate(card.credit_limit)}`,
                                                                  )
                                                                : "No limit"}
                                                        </span>
                                                    </div>

                                                    {/* Statement Information for Selected Month */}
                                                    <div className="mt-3 border-t border-(--border-subtle) pt-3 space-y-3">
                                                        <AnimatePresence
                                                            initial={false}
                                                        >
                                                            {otherUnpaidStatements.map(
                                                                (extraStmt) => {
                                                                    const extraDueStatus =
                                                                        getRelativeDueLabel(
                                                                            extraStmt.due_date,
                                                                            false,
                                                                        );
                                                                    const extraShortMonth =
                                                                        formatShortMonth(
                                                                            extraStmt.month,
                                                                        );
                                                                    return (
                                                                        <m.div
                                                                            key={
                                                                                extraStmt.id
                                                                            }
                                                                            {...collapse}
                                                                        >
                                                                            <div
                                                                                data-testid={`credit-card-unpaid-${card.id}-${extraStmt.month}`}
                                                                                className={`rounded-xl border border-(--border-ink) p-3 space-y-2 ${
                                                                                    extraDueStatus.isOverdue
                                                                                        ? "bg-(--pastel-coral-light)"
                                                                                        : "bg-(--pastel-butter-light)"
                                                                                }`}
                                                                            >
                                                                                <div className="flex items-baseline justify-between gap-2">
                                                                                    <span className="text-xs font-bold text-(--text-muted) min-w-0 flex-1">
                                                                                        Unpaid{" "}
                                                                                        <span className="text-(--text-ink)">
                                                                                            {
                                                                                                extraShortMonth
                                                                                            }
                                                                                        </span>
                                                                                    </span>
                                                                                    <span className="text-(--text-ink) font-display font-black text-base shrink-0">
                                                                                        <CurrencyText
                                                                                            amount={
                                                                                                extraStmt.statement_amount
                                                                                            }
                                                                                            size="sm"
                                                                                        />
                                                                                    </span>
                                                                                </div>

                                                                                <div className="flex items-center justify-between gap-2 text-xs">
                                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                                        <span
                                                                                            className="text-[11px] font-mono-num text-(--text-muted)"
                                                                                            title={`Due ${formatDisplayDate(extraStmt.due_date)}`}
                                                                                        >
                                                                                            {formatDisplayDate(
                                                                                                extraStmt.due_date,
                                                                                            )}
                                                                                        </span>
                                                                                        <CalendarStrip
                                                                                            daysRemaining={
                                                                                                extraDueStatus.isOverdue
                                                                                                    ? -1
                                                                                                    : extraDueStatus.daysDiff
                                                                                            }
                                                                                            status={
                                                                                                extraDueStatus.isOverdue
                                                                                                    ? "overdue"
                                                                                                    : undefined
                                                                                            }
                                                                                            totalDots={
                                                                                                5
                                                                                            }
                                                                                            size="xs"
                                                                                        />
                                                                                    </div>

                                                                                    <Badge
                                                                                        variant={
                                                                                            extraDueStatus.isOverdue
                                                                                                ? "over"
                                                                                                : "due"
                                                                                        }
                                                                                        size="sm"
                                                                                        className="shrink-0"
                                                                                        title={`Due ${formatDisplayDate(extraStmt.due_date)}`}
                                                                                    >
                                                                                        {
                                                                                            extraDueStatus.label
                                                                                        }
                                                                                    </Badge>
                                                                                </div>

                                                                                {extraStmt.notes && (
                                                                                    <p className="text-xs text-(--text-muted) italic line-clamp-1">
                                                                                        &ldquo;
                                                                                        {
                                                                                            extraStmt.notes
                                                                                        }
                                                                                        &rdquo;
                                                                                    </p>
                                                                                )}

                                                                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                                                                    <button
                                                                                        type="button"
                                                                                        aria-label={`Mark ${card.name} ${extraShortMonth} statement as Paid`}
                                                                                        onClick={() =>
                                                                                            handleTogglePaid(
                                                                                                extraStmt,
                                                                                            )
                                                                                        }
                                                                                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold border border-(--border-ink) shadow-cute-sm transition-press cursor-pointer bg-(--bg-card) hover:bg-(--pastel-mint-light) text-(--text-ink)"
                                                                                    >
                                                                                        <CheckCircle2 className="h-3.5 w-3.5 text-(--text-ink)" />
                                                                                        <span>
                                                                                            Mark
                                                                                            as
                                                                                            Paid
                                                                                        </span>
                                                                                    </button>

                                                                                    <button
                                                                                        type="button"
                                                                                        aria-label={`Edit ${card.name} ${extraShortMonth} statement`}
                                                                                        onClick={() =>
                                                                                            handleOpenLogStatement(
                                                                                                card,
                                                                                                extraStmt.month,
                                                                                            )
                                                                                        }
                                                                                        className="py-1.5 px-2.5 rounded-xl text-xs font-bold text-(--text-ink) bg-(--bg-canvas) hover:bg-(--pastel-butter-light) border border-(--border-ink) shadow-cute-sm transition-colors cursor-pointer shrink-0"
                                                                                    >
                                                                                        Edit
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                        </m.div>
                                                                    );
                                                                },
                                                            )}
                                                        </AnimatePresence>

                                                        {stmt ? (
                                                            <div className="space-y-2.5">
                                                                <div className="flex items-baseline justify-between">
                                                                    <span className="text-xs font-bold text-(--text-muted)">
                                                                        {viewMode ===
                                                                        "active" ? (
                                                                            <>
                                                                                Statement{" "}
                                                                                <span className="text-(--text-ink)">
                                                                                    {formatShortMonth(
                                                                                        cardMonth,
                                                                                    )}
                                                                                </span>
                                                                            </>
                                                                        ) : (
                                                                            "Statement"
                                                                        )}
                                                                    </span>
                                                                    <span className="text-(--text-ink) font-display font-black text-lg">
                                                                        <CurrencyText
                                                                            amount={
                                                                                stmt.statement_amount
                                                                            }
                                                                            size="md"
                                                                        />
                                                                    </span>
                                                                </div>

                                                                {/* Due Date & Status Badge Countdown */}
                                                                <div className="flex items-center justify-between text-xs">
                                                                    <div className="flex items-center gap-2">
                                                                        <span
                                                                            className="text-[11px] font-mono-num text-(--text-muted)"
                                                                            title={`Due ${formatDisplayDate(stmt.due_date)}`}
                                                                        >
                                                                            {formatDisplayDate(
                                                                                stmt.due_date,
                                                                            )}
                                                                        </span>
                                                                        <CalendarStrip
                                                                            daysRemaining={
                                                                                stmt.is_paid
                                                                                    ? null
                                                                                    : dueStatus?.isOverdue
                                                                                      ? -1
                                                                                      : (dueStatus?.daysDiff ??
                                                                                        null)
                                                                            }
                                                                            status={
                                                                                stmt.is_paid
                                                                                    ? "paid"
                                                                                    : dueStatus?.isOverdue
                                                                                      ? "overdue"
                                                                                      : undefined
                                                                            }
                                                                            totalDots={
                                                                                5
                                                                            }
                                                                            size="xs"
                                                                        />
                                                                    </div>

                                                                    {dueStatus && (
                                                                        <Badge
                                                                            variant={
                                                                                stmt.is_paid
                                                                                    ? "paid"
                                                                                    : dueStatus.isOverdue
                                                                                      ? "over"
                                                                                      : "due"
                                                                            }
                                                                            size="sm"
                                                                            title={`Due ${formatDisplayDate(stmt.due_date)}`}
                                                                        >
                                                                            {
                                                                                dueStatus.label
                                                                            }
                                                                        </Badge>
                                                                    )}
                                                                </div>

                                                                {isPartialPayment(
                                                                    stmt,
                                                                ) && (
                                                                    <div
                                                                        className="flex items-center justify-between gap-2 text-xs"
                                                                        data-testid={`credit-card-partial-${card.id}`}
                                                                    >
                                                                        <span className="font-bold text-(--text-muted)">
                                                                            Partial
                                                                        </span>
                                                                        <CurrencyText
                                                                            amount={
                                                                                stmt.amount_paid!
                                                                            }
                                                                            size="sm"
                                                                        />
                                                                    </div>
                                                                )}

                                                                {/* Utilisation meter if limit configured */}
                                                                {card.credit_limit &&
                                                                    card.credit_limit >
                                                                        0 && (
                                                                        <div className="pt-1">
                                                                            <MeterBar
                                                                                value={
                                                                                    stmt.statement_amount
                                                                                }
                                                                                max={
                                                                                    card.credit_limit
                                                                                }
                                                                                size="sm"
                                                                                aria-label={`${card.name} limit utilisation`}
                                                                            />
                                                                        </div>
                                                                    )}

                                                                {stmt.notes && (
                                                                    <p className="text-xs text-(--text-muted) italic line-clamp-1">
                                                                        &ldquo;
                                                                        {
                                                                            stmt.notes
                                                                        }
                                                                        &rdquo;
                                                                    </p>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <div
                                                                className="flex items-center justify-between gap-2 py-1"
                                                                data-testid={`credit-card-pending-${card.id}`}
                                                            >
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="text-xs font-bold text-(--text-muted)">
                                                                        {viewMode ===
                                                                        "active" ? (
                                                                            <>
                                                                                Pending{" "}
                                                                                <span className="text-(--text-ink)">
                                                                                    {formatShortMonth(
                                                                                        cardMonth,
                                                                                    )}
                                                                                </span>
                                                                            </>
                                                                        ) : (
                                                                            "Pending"
                                                                        )}
                                                                    </div>
                                                                    <div className="text-[11px] text-(--text-muted)">
                                                                        Statement{" "}
                                                                        {formatDisplayDate(
                                                                            pendingCycle!
                                                                                .statementDate,
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <Badge
                                                                    variant={
                                                                        pendingStatus!
                                                                            .isOverdue
                                                                            ? "over"
                                                                            : "due"
                                                                    }
                                                                    size="sm"
                                                                    className="shrink-0"
                                                                    title={`Due ${formatDisplayDate(pendingCycle!.dueDate)}`}
                                                                >
                                                                    {
                                                                        pendingStatus!
                                                                            .label
                                                                    }
                                                                </Badge>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Footer Actions: 1-Tap Paid / Unpaid Toggle & Log Statement */}
                                                <div className="mt-4 border-t border-(--border-subtle) pt-3 flex items-center justify-between gap-2">
                                                    {stmt ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                aria-label={
                                                                    stmt.is_paid
                                                                        ? `Mark ${card.name} statement as Unpaid`
                                                                        : `Mark ${card.name} statement as Paid`
                                                                }
                                                                onClick={() =>
                                                                    handleTogglePaid(
                                                                        stmt,
                                                                    )
                                                                }
                                                                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold border border-(--border-ink) shadow-cute-sm transition-press cursor-pointer ${
                                                                    stmt.is_paid
                                                                        ? "bg-(--pastel-mint) text-(--text-on-pastel) hover:opacity-90"
                                                                        : "bg-(--bg-card) hover:bg-(--pastel-mint-light) text-(--text-ink)"
                                                                }`}
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5 text-(--text-ink)" />
                                                                <span>
                                                                    {stmt.is_paid
                                                                        ? "Paid"
                                                                        : "Mark as Paid"}
                                                                </span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                aria-label={`Edit ${card.name} statement`}
                                                                onClick={() =>
                                                                    handleOpenLogStatement(
                                                                        card,
                                                                        cardMonth,
                                                                    )
                                                                }
                                                                className="py-1.5 px-2.5 rounded-xl text-xs font-bold text-(--text-ink) bg-(--bg-canvas) hover:bg-(--pastel-butter-light) border border-(--border-ink) shadow-cute-sm transition-colors cursor-pointer shrink-0"
                                                            >
                                                                Edit
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <button
                                                                type="button"
                                                                aria-label={`Mark ${card.name} statement as Paid`}
                                                                onClick={() =>
                                                                    setCycleToPay(
                                                                        pendingCycle,
                                                                    )
                                                                }
                                                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold border border-(--border-ink) shadow-cute-sm transition-press cursor-pointer bg-(--bg-card) hover:bg-(--pastel-mint-light) text-(--text-ink)"
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5 text-(--text-ink)" />
                                                                <span>
                                                                    Paid
                                                                </span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                aria-label={`Log statement for ${card.name}`}
                                                                onClick={() =>
                                                                    handleOpenLogStatement(
                                                                        card,
                                                                        cardMonth,
                                                                    )
                                                                }
                                                                className="py-1.5 px-2.5 rounded-xl text-xs font-bold text-(--text-ink) bg-(--pastel-lilac-light) hover:bg-(--pastel-lilac) hover:text-(--text-on-pastel) border border-(--border-ink) shadow-cute-sm transition-colors cursor-pointer shrink-0"
                                                            >
                                                                Edit Statement
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </m.div>
                                        );
                                    },
                                )}
                            </AnimatePresence>
                        </div>
                    )}
                </div>
            )}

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
                        subtitle={`${statementCard?.name || ""} • ${formatDisplayMonth(statementMonth)}`}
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
                            <div className="p-3 text-xs font-semibold rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50">
                                {stmtError}
                            </div>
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
                            autoFocus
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
                    variant="danger"
                    maxWidth="max-w-sm"
                >
                    <p className="text-xs text-(--text-muted) leading-relaxed">
                        Removes its statement history.
                    </p>
                </ConfirmModal>
            )}
        </div>
    );
}
