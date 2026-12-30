/**
 * BudgetHero: what's left to spend this month, then one bar showing how the
 * month's budget is split between spending, setting aside and savings.
 */

import type { ReactNode } from "react";
import { formatSGD, formatSGDEstimate } from "../../lib/currency";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { Skeleton } from "../ui/Skeleton";
import { StackedBar, type StackedBarTone } from "../ui/StackedBar";
import { TooltipPopover } from "../ui/TooltipPopover";

export interface BudgetHeroProps {
    allocated: number;
    spent: number;
    remaining: number;
    setAside: number;
    savings: number;
    /** Days in a row with something logged; shown when over budget. */
    logStreak?: number;
    loading?: boolean;
}

const DOT_CLASS: Record<string, string> = {
    pink: "bg-(--pastel-pink)",
    butter: "bg-(--pastel-butter)",
    mint: "bg-(--pastel-mint)",
};

export function BudgetHero({
    allocated,
    spent,
    remaining,
    setAside,
    savings,
    logStreak = 0,
    loading = false,
}: BudgetHeroProps) {
    const mask = useMoneyMask();
    const isOver = remaining < 0;
    const label = isOver ? "Over by" : "Left to Spend";

    let status: ReactNode = null;
    if (!isOver) status = <Badge variant="ok">On Track</Badge>;
    else if (logStreak > 0) {
        status = <Badge variant="slate">{logStreak}-day log streak</Badge>;
    }

    const parts: {
        id: string;
        label: string;
        value: number;
        tone: StackedBarTone;
    }[] = [
        { id: "spend", label: "Spend", value: allocated, tone: "pink" },
        {
            id: "set-aside",
            label: "Set aside",
            value: setAside,
            tone: "butter",
        },
        { id: "savings", label: "Savings", value: savings, tone: "mint" },
    ];
    const shown = parts.filter((p) => p.value > 0);

    if (loading) {
        return (
            <Card data-testid="budget-hero">
                <div aria-hidden="true">
                    <Skeleton className="h-9 w-40 max-w-full" />
                    <Skeleton className="mt-2 h-4 w-24" />
                    <Skeleton className="mt-5 h-4 w-full rounded-full" />
                </div>
            </Card>
        );
    }

    return (
        <Card data-testid="budget-hero">
            <div role="region" aria-label="Left to Spend">
                <div className="flex items-start justify-between gap-3">
                    <div
                        data-testid="budget-left-amount"
                        className="min-w-0 flex-1 text-(--text-ink)"
                    >
                        <CurrencyText
                            amount={Math.abs(remaining)}
                            size="hero"
                        />
                    </div>
                    {status && <span className="shrink-0">{status}</span>}
                </div>
                <div className="mt-0.5 flex items-center gap-1">
                    <span className="text-sm font-bold text-(--text-muted)">
                        {label}
                    </span>
                    <TooltipPopover
                        title={label}
                        ariaLabel={`${label} info`}
                        align="left"
                    >
                        {mask(
                            isOver
                                ? `${formatSGD(Math.abs(remaining))} over ${formatSGD(allocated)} to spend. Can be offset by saving in past or future months.`
                                : `Spend budget of ${formatSGD(allocated)} minus ${formatSGD(spent)} spent.`,
                        )}
                    </TooltipPopover>
                </div>
            </div>

            {shown.length > 0 && (
                <div className="mt-4" data-testid="budget-split">
                    <StackedBar
                        size="md"
                        ariaLabel="Budget split"
                        segments={shown.map((p) => ({
                            ...p,
                            // Names only: amounts stay behind privacy mode
                            tooltip: p.label,
                        }))}
                    />
                    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                        {shown.map((p) => (
                            <li
                                key={p.id}
                                className="flex items-start gap-1.5 text-xs font-bold"
                            >
                                <span
                                    aria-hidden="true"
                                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${DOT_CLASS[p.tone]}`}
                                />
                                <span>
                                    <span className="block text-(--text-muted)">
                                        {p.label}
                                    </span>
                                    <CurrencyText
                                        formatted={formatSGDEstimate(p.value)}
                                        className="text-sm text-(--text-ink)"
                                    />
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Card>
    );
}

export default BudgetHero;
