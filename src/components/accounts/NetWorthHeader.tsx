/**
 * NetWorthHeader: net worth over its 6-month curve, on the Accounts menu and
 * the Accounts page. With `onOpen` the whole hero opens the full history.
 */

import { ChevronRight } from "lucide-react";
import type { NetWorthSummary } from "../../hooks/useNetWorthSummary";
import { CurrencyText } from "../ui/CurrencyText";
import { Skeleton } from "../ui/Skeleton";
import { TrendCurve } from "../ui/TrendCurve";

export interface NetWorthHeaderProps {
    summary: NetWorthSummary;
    onOpen?: () => void;
}

export function NetWorthHeader({ summary, onOpen }: NetWorthHeaderProps) {
    if (summary.status === "none") return null;
    if (summary.status === "loading") {
        return (
            <div aria-hidden="true" className="px-0.5 py-1">
                <Skeleton className="h-[38px] w-48 max-w-full sm:h-[46px]" />
                <Skeleton className="mt-0.5 h-5 w-20" />
                <Skeleton className="mt-3 h-16 w-full rounded-2xl" />
            </div>
        );
    }

    const { amount, cardDebt, points } = summary;
    return (
        <div
            data-testid="net-worth-header"
            className={`relative px-0.5 py-1 ${onOpen ? "transition-press has-[button:active]:scale-[0.99]" : ""}`}
        >
            <div className="flex items-start gap-3">
                <div className="@container min-w-0 flex-1 text-(--text-ink)">
                    <CurrencyText
                        amount={amount}
                        size="page"
                        tone={amount < 0 ? "negative" : "inherit"}
                    />
                    <p className="mt-0.5 text-sm font-bold text-(--text-muted)">
                        Net worth
                        {/* The menu's Credit Cards row counts latest bills only,
                            so this total would seem to contradict it there */}
                        {onOpen && cardDebt > 0 && (
                            <span className="font-medium">
                                {" "}
                                after <CurrencyText amount={cardDebt} /> card
                                debt
                            </span>
                        )}
                    </p>
                </div>
                {onOpen && (
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-label="Net worth history"
                        onClick={onOpen}
                        // Covers the hero, so all of it is the tap area
                        className="flex min-h-11 min-w-6 shrink-0 cursor-pointer items-center justify-end text-(--text-muted) after:absolute after:inset-y-0 after:-inset-x-1.5 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-(--peony)"
                    >
                        <ChevronRight
                            aria-hidden="true"
                            className="h-5 w-5"
                            strokeWidth={2.5}
                        />
                    </button>
                )}
            </div>
            {points.length >= 2 && (
                <TrendCurve
                    data={points}
                    className="mt-3 h-16"
                    aria-label={`Net worth over the last ${points.length} months`}
                />
            )}
        </div>
    );
}

export default NetWorthHeader;
