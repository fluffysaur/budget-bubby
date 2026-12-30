/**
 * BudgetHero: what's left to spend this month, then one bar showing how the
 * month's budget is split between spending, setting aside and savings. It sits
 * straight on the page; `action` goes to the right of the figure.
 */

import type { ReactNode } from "react";
import { formatSGD, formatSGDEstimate } from "../../lib/currency";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import { Badge } from "../ui/Badge";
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
    /** Shown at the right of the figure, e.g. the Edit button. */
    action?: ReactNode;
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
    action,
}: BudgetHeroProps) {
    const mask = useMoneyMask();
    const isOver = remaining < 0;
    const label = isOver ? "Over by" : "Left to Spend";

    let status: ReactNode = null;
    if (!isOver) {
        status = (
            <Badge variant="ok" size="sm">
                On Track
            </Badge>
        );
    } else if (logStreak > 0) {
        status = (
            <Badge variant="slate" size="sm">
                {logStreak}-day log streak
            </Badge>
        );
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
            <div data-testid="budget-hero" className="px-0.5 py-1">
                <div aria-hidden="true">
                    <Skeleton className="h-[38px] w-48 max-w-full sm:h-[46px]" />
                    <Skeleton className="mt-0.5 h-5 w-24" />
                    <Skeleton className="mt-4 h-4 w-full rounded-full" />
                </div>
            </div>
        );
    }

    return (
        <div data-testid="budget-hero" className="px-0.5 py-1">
            <div role="region" aria-label="Left to Spend">
                <div className="flex items-center justify-between gap-3">
                    <div
                        data-testid="budget-left-amount"
                        className="@container min-w-0 flex-1 text-(--text-ink)"
                    >
                        <CurrencyText
                            amount={Math.abs(remaining)}
                            size="page"
                        />
                    </div>
                    {action && <div className="shrink-0">{action}</div>}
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
                    {status && <span className="ml-1 shrink-0">{status}</span>}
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
        </div>
    );
}

export default BudgetHero;
