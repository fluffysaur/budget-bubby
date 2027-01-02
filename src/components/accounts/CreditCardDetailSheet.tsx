/**
 * CreditCardDetailSheet: a card's statement, countdown, limit and settings,
 * with the buttons to log a statement and to edit or delete the card.
 */

import { useState } from "react";
import { CreditCard as CreditCardIcon, Pencil, Trash2 } from "lucide-react";
import { isPartialPayment } from "../../lib/creditCardPayments";
import { formatSGDEstimate } from "../../lib/currency";
import {
    formatDisplayDate,
    formatShortMonth,
    ordinal,
} from "../../lib/dateUtils";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import { isCardClosed } from "../../lib/closing";
import type { HouseholdMember } from "../../types/finance";
import { Button } from "../ui/Button";
import { CalendarStrip } from "../ui/CalendarStrip";
import { CurrencyText } from "../ui/CurrencyText";
import { DetailRows, DetailSheet } from "../ui/DetailSheet";
import { MetaList } from "../ui/MetaList";
import { MeterBar } from "../ui/MeterBar";
import { CreditCardDueBadge } from "./CreditCardDueBadge";
import type { CreditCardEntry } from "./creditCardEntry";

export interface CreditCardDetailSheetProps {
    /** Null closes the sheet. */
    entry: CreditCardEntry | null;
    members: HouseholdMember[];
    onClose: () => void;
    onEditStatement: (entry: CreditCardEntry) => void;
    onEditCard: (entry: CreditCardEntry) => void;
    onDeleteCard: (entry: CreditCardEntry) => void;
    /** Shown on a closed card in place of Edit Card. */
    onReopenCard?: (entry: CreditCardEntry) => void;
}

function CardDetail({ entry }: { entry: CreditCardEntry }) {
    const mask = useMoneyMask();
    const { card, cardMonth, stmt, pendingCycle, status } = entry;
    const dueDate = stmt?.due_date ?? pendingCycle!.dueDate;
    const limit = card.credit_limit ?? 0;

    return (
        <div className="space-y-4">
            <div>
                <p className="text-sm font-medium text-(--text-muted)">
                    {stmt ? "Statement" : "Pending"}{" "}
                    <span className="text-(--text-ink)">
                        {formatShortMonth(cardMonth)}
                    </span>
                </p>
                {stmt && (
                    <CurrencyText
                        amount={stmt.statement_amount}
                        size="hero"
                        className="text-(--text-ink)"
                    />
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                    <CreditCardDueBadge entry={entry} />
                    {stmt && (
                        <CalendarStrip
                            daysRemaining={
                                stmt.is_paid
                                    ? null
                                    : status.isOverdue
                                      ? -1
                                      : status.daysDiff
                            }
                            status={
                                stmt.is_paid
                                    ? "paid"
                                    : status.isOverdue
                                      ? "overdue"
                                      : undefined
                            }
                            totalDots={5}
                            size="xs"
                        />
                    )}
                </div>
            </div>

            {stmt && isPartialPayment(stmt) && (
                <div data-testid={`credit-card-partial-${card.id}`}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-(--text-muted)">
                            Partial
                        </span>
                        <CurrencyText
                            amount={stmt.amount_paid!}
                            className="shrink-0 text-(--text-ink)"
                        />
                    </div>
                    <MeterBar
                        value={stmt.amount_paid!}
                        max={stmt.statement_amount}
                        tone="ok"
                        size="sm"
                        className="mt-1.5"
                        aria-label={`${card.name} partial payment`}
                    />
                </div>
            )}

            {stmt && limit > 0 && (
                <div>
                    <p className="mb-1.5 text-sm font-medium text-(--text-muted)">
                        Limit used
                    </p>
                    <MeterBar
                        value={stmt.statement_amount}
                        max={limit}
                        size="sm"
                        aria-label={`${card.name} limit utilisation`}
                    />
                </div>
            )}

            {stmt?.notes && (
                <p className="wrap-break-word text-sm italic text-(--text-muted)">
                    &ldquo;{stmt.notes}&rdquo;
                </p>
            )}

            <DetailRows
                rows={[
                    ...(pendingCycle
                        ? [
                              {
                                  label: "Statement Date",
                                  value: formatDisplayDate(
                                      pendingCycle.statementDate,
                                  ),
                              },
                          ]
                        : []),
                    { label: "Due Date", value: formatDisplayDate(dueDate) },
                    {
                        label: "Statement Day",
                        value: ordinal(card.billing_day),
                    },
                    { label: "Due Day", value: ordinal(card.due_day) },
                    {
                        label: "Limit",
                        value: limit
                            ? mask(formatSGDEstimate(limit))
                            : "No limit",
                    },
                ]}
            />
        </div>
    );
}

export function CreditCardDetailSheet({
    entry,
    members,
    onClose,
    onEditStatement,
    onEditCard,
    onDeleteCard,
    onReopenCard,
}: CreditCardDetailSheetProps) {
    // Keep the last card while closing, so the sheet doesn't empty out
    const [shown, setShown] = useState(entry);
    if (entry && entry !== shown) setShown(entry);
    if (!shown) return null;

    const { card, stmt } = shown;
    const owner = members.find((member) => member.id === card.owner_id);

    return (
        <DetailSheet
            isOpen={entry !== null}
            onClose={onClose}
            title={card.name}
            subtitle={
                <MetaList
                    items={[
                        card.last4 && (
                            <span className="font-mono shrink-0 whitespace-nowrap">
                                •••• {card.last4}
                            </span>
                        ),
                        <span className="block min-w-0 truncate">
                            {card.bank}
                        </span>,
                        owner?.display_name,
                    ]}
                />
            }
            icon={<CreditCardIcon className="h-5 w-5" strokeWidth={2.5} />}
            footer={
                <>
                    <Button
                        variant="ghost"
                        size="icon-md"
                        aria-label={`Delete ${card.name}`}
                        className="mr-auto shrink-0"
                        onClick={() => onDeleteCard(shown)}
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                    {isCardClosed(card) ? (
                        onReopenCard && (
                            <Button
                                variant="secondary"
                                onClick={() => onReopenCard(shown)}
                            >
                                Reopen
                            </Button>
                        )
                    ) : (
                        <Button
                            variant="secondary"
                            aria-label={`Edit ${card.name}`}
                            leftIcon={<Pencil className="h-4 w-4" />}
                            onClick={() => onEditCard(shown)}
                        >
                            Edit Card
                        </Button>
                    )}
                    <Button
                        variant="primary"
                        aria-label={
                            stmt
                                ? `Edit ${card.name} statement`
                                : `Log statement for ${card.name}`
                        }
                        onClick={() => onEditStatement(shown)}
                    >
                        {stmt ? "Edit Statement" : "Log Statement"}
                    </Button>
                </>
            }
        >
            <CardDetail entry={shown} />
        </DetailSheet>
    );
}

export default CreditCardDetailSheet;
