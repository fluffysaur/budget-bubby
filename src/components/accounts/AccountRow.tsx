/**
 * AccountRow
 * One brokerage-style account row. All rows share the same grid and amount
 * track width, so columns line up. On phones the trend runs along the bottom
 * of the row, which leaves the name its full width.
 */

import type { ReactNode } from "react";
import { ChevronRight, Settings } from "lucide-react";
import type { Account } from "../../types/finance";
import type { AmountSize, ChangeMode } from "../../lib/accountChange";
import type { AccountTrend } from "../../lib/accountTrend";
import { cpfKindFor } from "../../lib/cpfAccounts";
import { TruncatedText } from "../ui/TruncatedText";
import { CurrencyText } from "../ui/CurrencyText";
import { AccountAvatar } from "./AccountAvatar";
import { AccountChangeText } from "./AccountChangeText";
import { AccountTrendSpark } from "./AccountTrendSpark";

export interface AccountRowProps {
    account: Account;
    trend?: AccountTrend;
    changeMode: ChangeMode;
    /** Smaller figures when the widest balance is long. */
    amountSize: AmountSize;
    editing: boolean;
    dragHandle?: ReactNode;
    onUpdateBalance?: (account: Account) => void;
    onEditAccount?: (account: Account) => void;
}

/** Phone sizes keep the name readable at 360px. */
const AMOUNT_TEXT: Record<AmountSize, string> = {
    regular: "text-[13px] sm:text-base",
    small: "text-xs sm:text-sm",
    smallest: "text-[11px] sm:text-sm",
};

/** The bottom padding on phones holds the trend, clear of the text. */
const NORMAL_LAYOUT =
    "min-h-19 grid-cols-[1.75rem_minmax(0,1fr)_var(--acct-amount-plain)] pt-1 pb-6.5 sm:min-h-14 sm:grid-cols-[1.75rem_minmax(0,1fr)_7.5rem_var(--acct-amount)] sm:py-2";
const EDIT_LAYOUT =
    "min-h-14 grid-cols-[1.5rem_1.75rem_minmax(0,1fr)_var(--acct-amount-plain)_2rem] py-2";

export function AccountRow({
    account,
    trend,
    changeMode,
    amountSize,
    editing,
    dragHandle,
    onUpdateBalance,
    onEditAccount,
}: AccountRowProps) {
    // The CPF badge, unless the name already says OA, SA or MA
    const kind = cpfKindFor(account);
    const cpfBadge =
        account.type === "CPF" &&
        !(kind && new RegExp(`\\b${kind}\\b`).test(account.name))
            ? (kind ?? "CPF")
            : null;
    const balance = (
        <CurrencyText amount={account.balance} className="font-bold" />
    );

    return (
        // The figure font sits on the grid so the `ch` tracks match the figures.
        <div
            data-testid="account-row"
            className={`relative grid items-center gap-x-1.5 font-num sm:gap-x-3 ${AMOUNT_TEXT[amountSize]} ${editing ? EDIT_LAYOUT : NORMAL_LAYOUT}`}
        >
            {editing && <span className="flex">{dragHandle}</span>}
            <AccountAvatar account={account} />

            <div className="min-w-0 font-sans">
                <div className="flex min-w-0 text-sm font-semibold text-(--text-ink)">
                    <TruncatedText text={account.name} infoButton />
                </div>
                {(account.is_joint || cpfBadge || account.notes) && (
                    <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                        {cpfBadge && (
                            <span className="shrink-0 rounded-md bg-(--pastel-lilac-light) px-1.5 py-0.5 text-2xs font-semibold text-(--text-ink)">
                                {cpfBadge}
                            </span>
                        )}
                        {account.is_joint && (
                            <span className="shrink-0 rounded-md bg-(--pastel-pink-light) px-1.5 py-0.5 text-2xs font-semibold text-(--text-ink)">
                                Joint
                            </span>
                        )}
                        {account.notes && (
                            <p className="truncate text-[11px] text-(--text-muted)">
                                {account.notes}
                            </p>
                        )}
                    </div>
                )}
            </div>

            {editing ? (
                <>
                    <span className="text-right text-(--text-ink)">
                        {balance}
                    </span>
                    {onEditAccount ? (
                        <button
                            type="button"
                            onClick={() => onEditAccount(account)}
                            aria-label={`Edit ${account.name}`}
                            title="Edit"
                            className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-(--border-field) bg-(--bg-card) text-(--text-ink) transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:bg-(--pastel-butter-light)"
                        >
                            <Settings className="h-3.5 w-3.5" />
                        </button>
                    ) : (
                        <span />
                    )}
                </>
            ) : (
                <>
                    <AccountTrendSpark
                        trend={trend}
                        variant="row"
                        accountName={account.name}
                    />
                    <button
                        type="button"
                        onClick={() => onUpdateBalance?.(account)}
                        aria-label={`Update balance for ${account.name}`}
                        className="flex min-h-11 min-w-0 cursor-pointer items-center justify-end gap-1.5 text-(--text-ink) transition-colors hover:text-emerald-600 dark:hover:text-emerald-400 after:absolute after:inset-0 after:content-[''] focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-(--pastel-lilac)"
                    >
                        <span className="flex min-w-0 flex-col items-end">
                            {balance}
                            {trend && (
                                <AccountChangeText
                                    trend={trend}
                                    mode={changeMode}
                                />
                            )}
                        </span>
                        <ChevronRight
                            className="hidden h-4 w-4 shrink-0 text-(--text-muted) sm:block"
                            strokeWidth={2.5}
                            aria-hidden="true"
                        />
                    </button>
                </>
            )}
        </div>
    );
}
