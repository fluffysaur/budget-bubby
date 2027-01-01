import { ceilToDollar, formatSGDEstimate } from "../../lib/currency";
import { CurrencyText } from "./CurrencyText";

export interface SpentOfBudgetProps {
    spent: number;
    budget: number;
    className?: string;
}

/**
 * "S$188 / S$800" under a spending meter: spent in bold, the budget lighter.
 * Whole dollars, with spent rounded up so it adds up with `formatLeft()`.
 */
export function SpentOfBudget({
    spent,
    budget,
    className = "",
}: SpentOfBudgetProps) {
    return (
        <span
            data-testid="spent-of-budget"
            className={`block truncate text-xs text-(--text-muted) ${className}`}
        >
            <CurrencyText
                formatted={formatSGDEstimate(ceilToDollar(spent))}
                className="font-bold text-(--text-ink)"
            />
            <span aria-hidden="true"> / </span>
            <span className="sr-only"> spent of </span>
            <CurrencyText
                formatted={formatSGDEstimate(budget)}
                className="font-semibold"
            />
        </span>
    );
}

export default SpentOfBudget;
