import { Badge } from "../ui/Badge";
import { CurrencyText } from "../ui/CurrencyText";
import { DetailRows } from "../ui/DetailSheet";
import { computeSavingsBreakdown } from "../../lib/financialFormulas";
import { formatSGD } from "../../lib/currency";

interface SavingsBreakdownCardProps {
    /** Budgeted Savings target for the month. */
    baseSavings: number;
    /** Spendable budget incl. Buffer. */
    spendableAllocated: number;
    spendableSpent: number;
}

/**
 * For the Savings sheet: total actual savings = base target + unspent (or
 * overspent) remainder.
 */
export function SavingsBreakdownCard({
    baseSavings,
    spendableAllocated,
    spendableSpent,
}: SavingsBreakdownCardProps) {
    const { base, excess, total } = computeSavingsBreakdown({
        baseSavings,
        spendableAllocated,
        spendableSpent,
    });

    return (
        <div className="space-y-4" data-testid="savings-breakdown">
            <div className="flex items-start justify-between gap-3">
                <CurrencyText
                    formatted={formatSGD(Math.abs(total))}
                    className="min-w-0 text-3xl font-bold text-(--text-ink)"
                />
                <Badge
                    variant={excess < 0 ? "over" : "ok"}
                    className="shrink-0"
                >
                    {excess < 0 ? "Below Base" : "On Track"}
                </Badge>
            </div>
            <DetailRows
                rows={[
                    { label: "Base", value: <CurrencyText amount={base} /> },
                    {
                        label: "Excess",
                        value: (
                            <CurrencyText
                                formatted={`${excess < 0 ? "-" : "+"}${formatSGD(Math.abs(excess))}`}
                            />
                        ),
                    },
                ]}
            />
            <p className="text-xs text-(--text-muted)">
                Excess is Spend budget left unspent, Buffer included.
                Overspending reduces it.
            </p>
        </div>
    );
}
