/**
 * NetWorthHeader: net worth over its 6-month curve, on the Accounts menu and
 * the Accounts page. With `onOpen` the whole card opens the full history.
 */

import { ChevronRight } from "lucide-react";
import type { NetWorthSummary } from "../../hooks/useNetWorthSummary";
import { Card } from "../ui/Card";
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
            <Card aria-hidden="true">
                <Skeleton className="h-9 w-44 max-w-full" />
                <Skeleton className="mt-2 h-4 w-20" />
                <Skeleton className="mt-4 h-16 w-full rounded-2xl" />
            </Card>
        );
    }

    const { amount, cardDebt, points } = summary;
    return (
        <Card data-testid="net-worth-header" className="relative">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 text-(--text-ink)">
                    <CurrencyText
                        amount={amount}
                        size="hero"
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
                        // Covers the card, so all of it is the tap area
                        className="flex min-h-11 shrink-0 cursor-pointer items-center text-(--text-muted) after:absolute after:inset-0 after:rounded-[22px]"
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
        </Card>
    );
}

export default NetWorthHeader;
