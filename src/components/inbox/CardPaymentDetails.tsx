/**
 * The card-payment part of an Inbox card (#426): which card was paid, the
 * statement it pays with a coverage meter, a card picker when the card is
 * ambiguous, and a new-statement form when the card has no unpaid statement.
 */

import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { Input } from "../ui/Input";
import { MeterBar } from "../ui/MeterBar";
import { TruncatedText } from "../ui/TruncatedText";
import { MONTH_NAMES_SHORT } from "../../lib/dateUtils";
import type {
    CardMatch,
    StatementPlan,
} from "../../lib/capture/cardPaymentMatch";
import type { CreditCard } from "../../types/finance";

export interface NewStatementDraft {
    month: string;
    dueDate: string;
}

export interface CardPaymentDetailsProps {
    amount: number;
    match: CardMatch;
    card: CreditCard | null;
    plan: StatementPlan | null;
    newStatement: NewStatementDraft | null;
    onPickCard: (cardId: string) => void;
    onNewStatementChange: (patch: Partial<NewStatementDraft>) => void;
}

function monthLabel(month: string): string {
    return MONTH_NAMES_SHORT[Number(month.slice(5, 7)) - 1] ?? month;
}

/** "2026-12-18" -> "18 Dec" */
function dayMonthLabel(date: string): string {
    return `${Number(date.slice(8, 10))} ${monthLabel(date.slice(0, 7))}`;
}

function CardPicker({
    match,
    card,
    onPickCard,
}: Pick<CardPaymentDetailsProps, "match" | "card" | "onPickCard">) {
    if (match.status === "matched") return null;
    const options = match.options;
    return (
        <Alert variant="warning" title="Which card?">
            <p>
                {match.status === "ambiguous"
                    ? `${options.length} cards match.`
                    : options.length > 0
                      ? "No card matches."
                      : "Add the card in Accounts first."}
            </p>
            {options.length > 0 && (
                <div
                    role="radiogroup"
                    aria-label="Card paid"
                    className="mt-2 flex flex-col gap-1.5"
                >
                    {options.map((option) => {
                        const selected = option.id === card?.id;
                        return (
                            <Button
                                key={option.id}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                variant="secondary"
                                className={`min-h-11 w-full justify-start text-left [&>span]:min-w-0 [&>span]:flex-1 ${
                                    selected ? "bg-(--pastel-lilac-light)" : ""
                                }`}
                                onClick={() => onPickCard(option.id)}
                            >
                                <span className="flex min-w-0 flex-1 items-center gap-2">
                                    <TruncatedText
                                        text={option.name}
                                        className="min-w-0 flex-1"
                                    />
                                    {option.last4 && (
                                        <span className="shrink-0 font-mono-num text-xs">
                                            ••{option.last4}
                                        </span>
                                    )}
                                </span>
                            </Button>
                        );
                    })}
                </div>
            )}
        </Alert>
    );
}

export function CardPaymentDetails({
    amount,
    match,
    card,
    plan,
    newStatement,
    onPickCard,
    onNewStatementChange,
}: CardPaymentDetailsProps) {
    return (
        <div className="space-y-3">
            <CurrencyText
                amount={amount}
                size="hero"
                tone="default"
                className="block font-display"
            />

            <CardPicker match={match} card={card} onPickCard={onPickCard} />

            {plan?.kind === "existing" && (
                <div
                    className="space-y-1.5"
                    data-testid="card-payment-statement"
                >
                    <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 text-sm text-(--text-muted)">
                            Statement{" "}
                            <span className="font-bold text-(--text-ink)">
                                {monthLabel(plan.statement.month)}
                            </span>
                            , due{" "}
                            <span className="font-bold text-(--text-ink)">
                                {dayMonthLabel(plan.statement.due_date)}
                            </span>
                        </span>
                        <Badge
                            variant={
                                plan.outcome === "partial" ? "butter" : "paid"
                            }
                            size="sm"
                            className="shrink-0"
                        >
                            {plan.outcome === "partial" ? "Part-paid" : "Paid"}
                        </Badge>
                    </div>
                    <MeterBar
                        value={Math.min(
                            plan.alreadyPaid + amount,
                            Number(plan.statement.statement_amount),
                        )}
                        max={Number(plan.statement.statement_amount)}
                        tone="ok"
                        size="lg"
                        aria-label="Statement covered"
                    />
                    {plan.outcome === "over" ? (
                        <p className="text-xs text-(--text-muted)">
                            Owed{" "}
                            <CurrencyText
                                amount={
                                    Number(plan.statement.statement_amount) -
                                    plan.alreadyPaid
                                }
                                size="inline"
                                tone="default"
                            />
                            . Extra{" "}
                            <CurrencyText amount={plan.extra} size="inline" />{" "}
                            is not carried over.
                        </p>
                    ) : (
                        plan.outcome === "partial" && (
                            <p className="text-right text-xs text-(--text-muted)">
                                <CurrencyText
                                    amount={plan.left}
                                    size="inline"
                                    tone="default"
                                />{" "}
                                left
                            </p>
                        )
                    )}
                </div>
            )}

            {plan?.kind === "new" && newStatement && (
                <Alert variant="info" title="No statement">
                    <p>Create one for this payment.</p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Input
                            id="card-payment-month"
                            label="Month"
                            type="month"
                            value={newStatement.month}
                            onChange={(e) =>
                                onNewStatementChange({ month: e.target.value })
                            }
                        />
                        <Input
                            id="card-payment-due"
                            label="Due"
                            type="date"
                            value={newStatement.dueDate}
                            onChange={(e) =>
                                onNewStatementChange({
                                    dueDate: e.target.value,
                                })
                            }
                        />
                    </div>
                </Alert>
            )}
        </div>
    );
}

export default CardPaymentDetails;
