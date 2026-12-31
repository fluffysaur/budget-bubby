/**
 * BalanceRow: one account in Update Balances. Plain text until tapped, then it
 * opens in place with its amount ready to type; Enter or Next moves on.
 */

import { ChevronUp } from "lucide-react";
import { daysSince } from "../../lib/accountTrend";
import { formatAgeShort } from "../../lib/milesFormat";
import type { Account } from "../../types/finance";
import { CurrencyInput } from "../ui/CurrencyInput";
import { CurrencyText } from "../ui/CurrencyText";
import { AccountAvatar } from "./AccountAvatar";

export interface BalanceRowProps {
    account: Account;
    /** What is typed so far, as a plain number string. */
    value: string;
    error?: string;
    isOpen: boolean;
    /** Another row follows, so the keypad offers Next. */
    hasNext: boolean;
    onToggle: () => void;
    onValueChange: (value: string) => void;
    onNext: () => void;
}

export function BalanceRow({
    account,
    value,
    error,
    isOpen,
    hasNext,
    onToggle,
    onValueChange,
    onNext,
}: BalanceRowProps) {
    const entered = parseFloat(value);
    const diff = isNaN(entered) ? 0 : entered - account.balance;
    const isChanged = Math.abs(diff) >= 0.01;
    const days = daysSince(account.updated_at, new Date());

    return (
        <li
            data-testid={`balance-row-${account.id}`}
            data-tap-row
            data-keypad-row
            data-open={isOpen}
            className={
                isOpen
                    ? "bg-(--pastel-lilac-light)"
                    : isChanged
                      ? diff > 0
                          ? "bg-(--tone-ok-bg)"
                          : "bg-(--bg-cream)"
                      : ""
            }
        >
            <button
                type="button"
                aria-expanded={isOpen}
                onClick={onToggle}
                className="flex min-h-15 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-(--bg-cream)/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--peony)"
            >
                <AccountAvatar account={account} showStaleDot={false} />
                <span className="min-w-0 flex-1">
                    <span
                        className={`block text-sm font-semibold text-(--text-ink) ${isOpen ? "line-clamp-2 wrap-break-word" : "truncate"}`}
                    >
                        {account.name}
                    </span>
                    <span
                        className={`block text-xs ${isChanged ? "font-semibold text-(--text-ink)" : "font-medium text-(--text-muted)"}`}
                    >
                        {isChanged ? (
                            <>
                                {diff > 0 ? "+" : "-"}
                                <CurrencyText amount={Math.abs(diff)} />
                            </>
                        ) : isOpen ? (
                            <>
                                Was{" "}
                                <CurrencyText
                                    amount={account.balance}
                                    tone="muted"
                                />
                            </>
                        ) : days !== null ? (
                            formatAgeShort(days)
                        ) : (
                            account.type
                        )}
                    </span>
                    {error && !isOpen && (
                        <span className="block text-xs font-semibold text-(--accent-coral)">
                            {error}
                        </span>
                    )}
                </span>
                {isOpen ? (
                    <ChevronUp
                        className="h-4 w-4 shrink-0 text-(--text-muted)"
                        strokeWidth={2.5}
                        aria-hidden="true"
                    />
                ) : (
                    <CurrencyText
                        amount={isNaN(entered) ? account.balance : entered}
                        className="shrink-0 text-base font-bold text-(--text-ink)"
                    />
                )}
            </button>
            {isOpen && (
                <div className="px-3 pb-3">
                    <CurrencyInput
                        aria-label={`Balance for ${account.name}`}
                        data-keypad-title={account.name}
                        data-keypad-next={hasNext ? "true" : undefined}
                        enterKeyHint={hasNext ? "next" : "done"}
                        entry="cents"
                        allowNegative
                        // The user tapped this row to type in it
                        autoFocus
                        value={value}
                        onValueChange={onValueChange}
                        onKeyDown={(e) => {
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            onNext();
                        }}
                        error={error}
                    />
                </div>
            )}
        </li>
    );
}

export default BalanceRow;
