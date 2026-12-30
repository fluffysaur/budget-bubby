/**
 * The statement part of a card bill payment's card (#426): which card was paid, the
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
    CardPaymentView,
    NewStatementDraft,
} from "../../lib/inbox/sortViews";

export interface CardPaymentDetailsProps extends Omit<
    CardPaymentView,
    "last4"
> {
    amount: number;
    onPickCard: (cardId: string) => void;
    onAddCard: () => void;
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
    isGuess,
    onPickCard,
    onAddCard,
}: Pick<
    CardPaymentDetailsProps,
    "match" | "card" | "isGuess" | "onPickCard" | "onAddCard"
>) {
    if (match.status === "matched") return null;
    const options = match.options;
    if (options.length === 0) {
        return (
            <Alert
                variant="warning"
                title="No cards yet"
                action={
                    <Button variant="secondary" size="sm" onClick={onAddCard}>
                        Add Card
                    </Button>
                }
            >
                Add the card it pays.
            </Alert>
        );
    }
    return (
        <Alert variant="warning" title="Which card?">
            <p>
                {isGuess
                    ? "This one owes the same amount."
                    : match.status === "ambiguous"
                      ? `${options.length} cards match.`
                      : "No card matches."}
            </p>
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
                                    <span className="shrink-0 font-mono text-xs">
                                        ••{option.last4}
                                    </span>
                                )}
                            </span>
                        </Button>
                    );
                })}
            </div>
        </Alert>
    );
}

export function CardPaymentDetails({
    amount,
    match,
    card,
    isGuess,
    plan,
    newStatement,
    onPickCard,
    onAddCard,
    onNewStatementChange,
}: CardPaymentDetailsProps) {
    return (
        <div className="space-y-3">
            <CardPicker
                match={match}
                card={card}
                isGuess={isGuess}
                onPickCard={onPickCard}
                onAddCard={onAddCard}
            />

            {plan?.kind === "existing" && (
                <div
                    className="space-y-1.5"
                    data-testid="card-payment-statement"
                >
                    <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 text-sm text-(--text-muted)">
                            Statement{" "}
                            <span className="font-semibold text-(--text-ink)">
                                {monthLabel(plan.statement.month)}
                            </span>
                            , due{" "}
                            <span className="font-semibold text-(--text-ink)">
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
                            <CurrencyText
                                className="font-semibold"
                                amount={plan.extra}
                                size="inline"
                            />{" "}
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
