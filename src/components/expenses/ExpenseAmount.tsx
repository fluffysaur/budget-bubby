/**
 * An expense's amount in a list. A personal view shows the member's share of a
 * shared expense, with the full price beneath, so rows add up to their totals.
 */

import { CurrencyText } from "../ui/CurrencyText";
import { getMemberExpenseShare } from "../../lib/financialFormulas";
import type { Expense } from "../../types/finance";

export interface ExpenseAmountProps {
    expense: Expense;
    /** Personal view: whose share to show. Leave out for the household. */
    memberId?: string | null;
}

export function ExpenseAmount({ expense, memberId }: ExpenseAmountProps) {
    if (!memberId || !expense.is_shared) {
        return <CurrencyText amount={expense.amount} size="md" />;
    }
    return (
        <>
            <CurrencyText
                amount={getMemberExpenseShare(expense, memberId, memberId)}
                size="md"
            />
            <div
                data-testid="expense-full-amount"
                className="text-2xs font-medium text-(--text-muted)"
            >
                of{" "}
                <CurrencyText
                    amount={expense.amount}
                    className="font-medium"
                />
            </div>
        </>
    );
}

export default ExpenseAmount;
