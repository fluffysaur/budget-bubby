/**
 * NetWorthSheet: the account type filter, the net worth chart and how the
 * figure breaks down by type. The filter only changes what this sheet shows.
 */

import { useMemo, useState } from "react";
import type {
    Account,
    AccountSnapshot,
    AccountType,
    CreditCardStatement,
} from "../../types/finance";
import {
    ACCOUNT_TYPE_FILTER_LABELS,
    ACCOUNT_TYPE_ORDER,
    calculateFilteredNetWorth,
    filterAccountsByTypes,
    getAccountFilterLabel,
    includesCardDebt,
    toggleAccountType,
} from "../../lib/accountTypeFilter";
import { openAccounts } from "../../lib/closing";
import { CurrencyText } from "../ui/CurrencyText";
import { DetailSheet } from "../ui/DetailSheet";
import { AccountTypeFilterBar } from "./AccountTypeFilterBar";
import { NetWorthChart } from "./NetWorthChart";

export interface NetWorthSheetProps {
    isOpen: boolean;
    onClose: () => void;
    /** Closed ones too: they count in the chart's past months. */
    accounts: Account[];
    snapshots?: AccountSnapshot[];
    /** Already limited to the active perspective. */
    statements: CreditCardStatement[];
    cardDebt: number;
    onUpdateBalances: () => void;
}

const sumBalances = (accounts: Account[]) =>
    Math.round(accounts.reduce((sum, a) => sum + a.balance, 0) * 100) / 100;

const countLabel = (count: number) =>
    `${count} account${count === 1 ? "" : "s"}`;

export function NetWorthSheet({
    isOpen,
    onClose,
    accounts,
    snapshots,
    statements,
    cardDebt,
    onUpdateBalances,
}: NetWorthSheetProps) {
    // Empty = All
    const [typeFilter, setTypeFilter] = useState<AccountType[]>([]);
    const availableTypes = useMemo(
        () => Array.from(new Set(accounts.map((a) => a.type))),
        [accounts],
    );
    // Drop stale selections (e.g. the last Other account was deleted)
    const activeTypes = useMemo(
        () => typeFilter.filter((t) => availableTypes.includes(t)),
        [typeFilter, availableTypes],
    );
    const filtered = useMemo(
        () => filterAccountsByTypes(accounts, activeTypes),
        [accounts, activeTypes],
    );
    const debtApplies = includesCardDebt(activeTypes);
    const chartStatements = useMemo(
        () => (debtApplies ? statements : []),
        [debtApplies, statements],
    );

    const totalAssets = sumBalances(filtered);
    const breakdown = ACCOUNT_TYPE_ORDER.map((type) => {
        const own = openAccounts(filtered).filter((a) => a.type === type);
        return { type, count: own.length, total: sumBalances(own) };
    }).filter((row) => row.count > 0);

    return (
        <DetailSheet
            isOpen={isOpen}
            onClose={onClose}
            title="Net Worth"
            data-testid="net-worth-sheet"
            bodyClassName="space-y-4"
        >
            <AccountTypeFilterBar
                selected={activeTypes}
                availableTypes={availableTypes}
                onToggle={(type) =>
                    setTypeFilter(toggleAccountType(activeTypes, type))
                }
                onClear={() => setTypeFilter([])}
            />

            <NetWorthChart
                accounts={filtered}
                snapshots={snapshots}
                statements={chartStatements}
                title={getAccountFilterLabel(activeTypes)}
                total={calculateFilteredNetWorth(
                    accounts,
                    activeTypes,
                    cardDebt,
                )}
                caption={
                    debtApplies && cardDebt > 0 ? (
                        <>
                            <CurrencyText amount={cardDebt} /> card debt
                        </>
                    ) : (
                        countLabel(openAccounts(filtered).length)
                    )
                }
                onUpdateBalances={onUpdateBalances}
            />

            <dl
                data-testid="net-worth-breakdown"
                className="divide-y divide-(--border-subtle)"
            >
                {breakdown.map((row) => (
                    <div
                        key={row.type}
                        className="flex min-h-14 items-center justify-between gap-3 py-2"
                    >
                        <dt className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-(--text-ink)">
                                {ACCOUNT_TYPE_FILTER_LABELS[row.type]}
                            </p>
                            <p className="text-xs text-(--text-muted)">
                                {countLabel(row.count)}
                            </p>
                        </dt>
                        <dd className="flex shrink-0 flex-col items-end text-(--text-ink)">
                            <CurrencyText amount={row.total} size="sm" />
                            <span className="text-xs text-(--text-muted)">
                                {(totalAssets > 0
                                    ? (row.total / totalAssets) * 100
                                    : 0
                                ).toFixed(1)}
                                % of assets
                            </span>
                        </dd>
                    </div>
                ))}
                {debtApplies && cardDebt > 0 && (
                    <div className="flex min-h-14 items-center justify-between gap-3 py-2">
                        <dt className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-(--text-ink)">
                                Card debt
                            </p>
                            <p className="text-xs text-(--text-muted)">
                                Unpaid statements, taken off
                            </p>
                        </dt>
                        <dd className="shrink-0 text-(--text-ink)">
                            <CurrencyText amount={-cardDebt} size="sm" />
                        </dd>
                    </div>
                )}
            </dl>
        </DetailSheet>
    );
}

export default NetWorthSheet;
