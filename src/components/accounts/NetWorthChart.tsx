/**
 * NetWorthChart Component
 * The figure over its history, for the Net Worth sheet. No slab of its own.
 * Responsive Recharts Area Chart displaying:
 * - Net Worth history built only from real balance snapshots
 *   (see calculateMonthlyBalanceTrends: accounts count from their first update)
 * - "No History" empty state until there are at least 2 months of data
 */

import { useId, useMemo, type ReactNode } from "react";
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from "recharts";
import { CalendarCheck } from "lucide-react";
import type {
    Account,
    AccountSnapshot,
    CreditCardStatement,
} from "../../types/finance";
import { formatDisplayMonth } from "../../lib/dateUtils";
import { calculateMonthlyBalanceTrends } from "../../lib/financialFormulas";
import { useCurrentMonth } from "../../hooks/useCurrentMonth";
import { TooltipPopover } from "../ui/TooltipPopover";
import { CurrencyText } from "../ui/CurrencyText";
import { Button } from "../ui/Button";
import { TruncatedText } from "../ui/TruncatedText";

export interface NetWorthDataPoint {
    date: string;
    netWorth: number;
}

export interface NetWorthChartProps {
    data?: NetWorthDataPoint[];
    accounts?: Account[];
    snapshots?: AccountSnapshot[];
    statements?: CreditCardStatement[];
    onUpdateBalances?: () => void;
    /** Title/legend label reflecting the active account type filter. */
    title?: string;
    /** Headline figure; defaults to the latest point. */
    total?: number;
    /** Small line under the label. */
    caption?: ReactNode;
    className?: string;
}

interface NetWorthTooltipEntry {
    dataKey: string;
    name: string;
    value: number;
    color?: string;
}

interface NetWorthCustomTooltipProps {
    active?: boolean;
    payload?: NetWorthTooltipEntry[];
    label?: string;
}

function CustomTooltip({ active, payload, label }: NetWorthCustomTooltipProps) {
    if (!active || !payload || !payload.length) return null;

    return (
        <div className="rounded-xl border border-(--border-subtle) bg-(--bg-card) p-3 shadow-dock text-xs space-y-2 min-w-42.5">
            <div className="font-semibold text-(--text-ink) font-display pb-1 border-b border-(--border-subtle)">
                {label}
            </div>
            {payload.map((entry) => (
                <div
                    key={entry.dataKey}
                    className="flex items-center justify-between gap-3"
                >
                    <span className="text-(--text-muted)">{entry.name}:</span>
                    <span className="text-(--text-ink)">
                        <CurrencyText amount={entry.value} />
                    </span>
                </div>
            ))}
        </div>
    );
}

export function NetWorthChart({
    data,
    accounts,
    snapshots,
    statements,
    onUpdateBalances,
    title = "Net Worth",
    total,
    caption,
    className = "",
}: NetWorthChartProps) {
    const currentM = useCurrentMonth();
    const gradientId = useId();
    const chartData = useMemo<NetWorthDataPoint[]>(() => {
        if (data && data.length > 0) {
            return data;
        }
        return calculateMonthlyBalanceTrends(
            accounts || [],
            snapshots || [],
            6,
            currentM,
            statements || [],
        ).map((point) => ({
            date: formatDisplayMonth(point.month),
            netWorth: point.netWorth,
        }));
    }, [data, accounts, snapshots, statements, currentM]);

    const hasHistory = chartData.length >= 2;
    const figure = total ?? chartData[chartData.length - 1]?.netWorth;

    return (
        <div className={`space-y-4 ${className}`}>
            <div data-testid="net-worth-figure" className="text-(--text-ink)">
                {figure !== undefined && (
                    <CurrencyText
                        amount={figure}
                        size="hero"
                        tone={figure < 0 ? "negative" : "inherit"}
                    />
                )}
                <div className="mt-0.5 flex min-w-0 items-center gap-1">
                    <h3 className="min-w-0 text-sm font-bold text-(--text-muted)">
                        <TruncatedText text={title} />
                    </h3>
                    <TooltipPopover
                        title="Net Worth Formula"
                        ariaLabel="Net Worth Formula"
                        align="left"
                        className="shrink-0"
                    >
                        Account balances, minus unpaid card statements when All
                        or Cash is selected. Accounts are included from their
                        first balance update.
                    </TooltipPopover>
                </div>
                {caption && (
                    <p className="text-xs text-(--text-muted)">{caption}</p>
                )}
            </div>

            {!hasHistory ? (
                <div
                    data-testid="net-worth-no-history"
                    className="flex flex-col items-center justify-center py-8 text-center"
                >
                    <h3 className="text-base font-bold text-(--text-ink) font-display">
                        No History
                    </h3>
                    <p className="mt-1.5 text-sm text-(--text-muted)">
                        Update balances monthly to see your trend.
                    </p>
                    {onUpdateBalances && (
                        <Button
                            variant="primary"
                            size="sm"
                            className="mt-4"
                            onClick={onUpdateBalances}
                            leftIcon={
                                <CalendarCheck
                                    className="h-4 w-4"
                                    strokeWidth={2.5}
                                />
                            }
                        >
                            Update Balances
                        </Button>
                    )}
                </div>
            ) : (
                /* Chart Canvas */
                <div className="h-56 w-full text-violet-500 sm:h-64 dark:text-violet-300">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={chartData}
                            margin={{
                                top: 10,
                                right: 10,
                                left: -8,
                                bottom: 0,
                            }}
                        >
                            <defs>
                                <linearGradient
                                    id={gradientId}
                                    x1="0"
                                    y1="0"
                                    x2="0"
                                    y2="1"
                                >
                                    <stop
                                        offset="5%"
                                        stopColor="currentColor"
                                        stopOpacity={0.4}
                                    />
                                    <stop
                                        offset="95%"
                                        stopColor="currentColor"
                                        stopOpacity={0.0}
                                    />
                                </linearGradient>
                            </defs>
                            <CartesianGrid
                                strokeDasharray="3 3"
                                opacity={0.12}
                                vertical={false}
                            />
                            <XAxis
                                dataKey="date"
                                tickLine={false}
                                axisLine={false}
                                tick={{
                                    fontSize: 11,
                                    fill: "var(--text-faint)",
                                }}
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                tick={{
                                    fontSize: 11,
                                    fill: "var(--text-faint)",
                                }}
                                tickFormatter={(v) => {
                                    if (Math.abs(v) >= 1000) {
                                        return `S$${(v / 1000).toFixed(0)}k`;
                                    }
                                    return `S$${v}`;
                                }}
                            />
                            <Tooltip content={<CustomTooltip />} />
                            <Area
                                type="monotone"
                                dataKey="netWorth"
                                name={title}
                                stroke="currentColor"
                                strokeWidth={2.5}
                                fillOpacity={1}
                                fill={`url(#${gradientId})`}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );
}

export default NetWorthChart;
