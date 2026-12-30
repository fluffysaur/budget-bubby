/**
 * AccountTrendSpark
 * Compact 6-month balance trend for one account.
 * - "card": sparkline + change text, or a "Needs 2 updates" hint
 * - "row": a band under the text on phones, a column from `sm` up; a dashed
 *   line without history
 */

import { Sparkline } from "../ui/Sparkline";
import { TrendCurve } from "../ui/TrendCurve";
import { TREND_MONTHS, type AccountTrend } from "../../lib/accountTrend";
import type { ChangeMode } from "../../lib/accountChange";
import { AccountChangeText } from "./AccountChangeText";

export interface AccountTrendSparkProps {
    trend?: AccountTrend;
    variant: "card" | "row";
    accountName: string;
    /** Card only: rows print the change beneath the balance instead. */
    changeMode?: ChangeMode;
}

/** Starts under the name: the avatar track plus the row's gap. */
const ROW_BAND = "absolute right-0 left-[2.125rem] sm:static";

export function AccountTrendSpark({
    trend,
    variant,
    accountName,
    changeMode = "amount",
}: AccountTrendSparkProps) {
    if (!trend) {
        if (variant === "row") {
            return (
                <span
                    role="img"
                    aria-label={`${accountName} has no balance trend yet`}
                    data-testid="account-trend-empty"
                    className={`${ROW_BAND} bottom-3 block border-t-2 border-dashed border-(--text-faint) opacity-50`}
                />
            );
        }
        return (
            <span
                data-testid="account-trend-empty"
                className="shrink-0 text-2xs font-medium text-(--text-muted)"
            >
                Needs 2 updates
            </span>
        );
    }

    const label = `${accountName} balance trend, last ${TREND_MONTHS} months`;
    if (variant === "row") {
        return (
            <TrendCurve
                data={trend.points}
                // Never red. Flat is neutral, so green always means growth.
                tone={trend.delta > 0 ? "up" : "neutral"}
                showDot={false}
                aria-label={label}
                className={`${ROW_BAND} bottom-0 h-[22px] sm:h-[30px]`}
            />
        );
    }

    const isUp = trend.delta >= 0;
    const sparkline = (
        <Sparkline
            data={trend.points}
            width={120}
            height={32}
            // Calm framing: green when up, neutral otherwise. Never red.
            tone={isUp ? "ok" : "neutral"}
            aria-label={label}
            // The shared "ok" tone is too pale for a thin line on a card
            className={
                isUp
                    ? "[&_circle]:fill-emerald-600 [&_polyline]:stroke-emerald-600 dark:[&_circle]:fill-emerald-400 dark:[&_polyline]:stroke-emerald-400"
                    : ""
            }
        />
    );

    return (
        <div className="flex shrink-0 flex-col items-end gap-0.5">
            {sparkline}
            <AccountChangeText trend={trend} mode={changeMode} />
        </div>
    );
}

export default AccountTrendSpark;
