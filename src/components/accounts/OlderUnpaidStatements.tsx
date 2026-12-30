/**
 * OlderUnpaidStatements: logged bills from before each card's latest
 * statement that are still unpaid, so none is missed in the Current view.
 */

import { AnimatePresence, m } from "motion/react";
import { formatDisplayDate, formatShortMonth } from "../../lib/dateUtils";
import { listItem } from "../../lib/motion";
import type { CreditCard, CreditCardStatement } from "../../types/finance";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";

export interface OlderUnpaidBill {
    card: CreditCard;
    statement: CreditCardStatement;
    /** Due wording, e.g. "Overdue 5 days". */
    dueLabel: string;
    isOverdue: boolean;
}

export interface OlderUnpaidStatementsProps {
    bills: OlderUnpaidBill[];
    onPay: (statement: CreditCardStatement) => void;
    onEdit: (card: CreditCard, month: string) => void;
}

export function OlderUnpaidStatements({
    bills,
    onPay,
    onEdit,
}: OlderUnpaidStatementsProps) {
    if (bills.length === 0) return null;

    return (
        <section aria-label="Older unpaid statements">
            <h3 className="mb-2 px-1 text-sm font-bold text-(--text-ink)">
                Older Unpaid
            </h3>
            <Card padding="none" className="px-3.5">
                <ul className="divide-y divide-(--border-subtle)">
                    <AnimatePresence initial={false}>
                        {bills.map(
                            ({ card, statement, dueLabel, isOverdue }) => {
                                const month = formatShortMonth(statement.month);
                                return (
                                    <m.li
                                        key={statement.id}
                                        {...listItem}
                                        data-testid={`credit-card-unpaid-${card.id}-${statement.month}`}
                                        className="py-2.5"
                                    >
                                        <div className="flex items-center gap-2 text-(--text-ink)">
                                            <div className="min-w-0 flex-1">
                                                <TruncatedText
                                                    text={`${month}, ${card.name}`}
                                                    className="text-sm font-bold"
                                                />
                                            </div>
                                            <CurrencyText
                                                amount={
                                                    statement.statement_amount
                                                }
                                                size="sm"
                                                className="shrink-0"
                                            />
                                        </div>
                                        <div className="mt-1 flex items-center gap-2">
                                            <div className="min-w-0 flex-1">
                                                <Badge
                                                    variant={
                                                        isOverdue
                                                            ? "over"
                                                            : "due"
                                                    }
                                                    size="sm"
                                                    title={`Due ${formatDisplayDate(statement.due_date)}`}
                                                >
                                                    {dueLabel}
                                                </Badge>
                                            </div>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="min-h-11 shrink-0"
                                                aria-label={`Edit ${card.name} ${month} statement`}
                                                onClick={() =>
                                                    onEdit(
                                                        card,
                                                        statement.month,
                                                    )
                                                }
                                            >
                                                Edit
                                            </Button>
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                className="min-h-11 shrink-0"
                                                aria-label={`Mark ${card.name} ${month} statement as Paid`}
                                                onClick={() => onPay(statement)}
                                            >
                                                Mark Paid
                                            </Button>
                                        </div>
                                    </m.li>
                                );
                            },
                        )}
                    </AnimatePresence>
                </ul>
            </Card>
        </section>
    );
}

export default OlderUnpaidStatements;
