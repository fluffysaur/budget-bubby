/**
 * Collapsible, paginated Coin History section for the active Piggy Bank card.
 */

import { useEffect, useMemo, useState } from "react";
import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    History,
    Trash2,
} from "lucide-react";
import type { HouseholdMember, PiggyCoin } from "../../types/finance";
import { formatDisplayDate } from "../../lib/dateUtils";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { TruncatedText } from "../ui/TruncatedText";

const PAGE_SIZE = 5;

export interface PiggyCoinHistorySectionProps {
    piggyId: string;
    coins: readonly PiggyCoin[];
    members: readonly HouseholdMember[];
    canDeleteCoins: boolean;
    onDeleteCoin: (coinId: string) => Promise<void>;
}

export function PiggyCoinHistorySection({
    piggyId,
    coins,
    members,
    canDeleteCoins,
    onDeleteCoin,
}: PiggyCoinHistorySectionProps) {
    const [expanded, setExpanded] = useState(false);
    const [page, setPage] = useState(0);
    const [confirmCoin, setConfirmCoin] = useState<PiggyCoin | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setPage(0);
        setConfirmCoin(null);
        setError(null);
    }, [piggyId]);

    const memberMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const m of members) {
            map.set(m.id, m.display_name);
        }
        return map;
    }, [members]);

    const entries = useMemo(
        () =>
            coins
                .filter((c) => c.piggy_id === piggyId)
                .slice()
                .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
        [coins, piggyId],
    );

    const totalPages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages - 1);
    const pageEntries = useMemo(
        () =>
            entries.slice(
                safePage * PAGE_SIZE,
                safePage * PAGE_SIZE + PAGE_SIZE,
            ),
        [entries, safePage],
    );

    const handleConfirmDelete = async () => {
        if (!confirmCoin) return;
        const coinId = confirmCoin.id;
        setConfirmCoin(null);
        setDeletingId(coinId);
        setError(null);
        try {
            await onDeleteCoin(coinId);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not delete entry",
            );
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="mt-1 w-full border-t-2 border-(--border-ink)/10 pt-2">
            <button
                type="button"
                aria-expanded={expanded}
                data-testid="piggy-history-toggle"
                onClick={() => setExpanded((prev) => !prev)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-bold text-(--text-ink) transition-colors hover:bg-(--bg-cream)"
            >
                <span className="flex items-center gap-2">
                    <History
                        className="h-3.5 w-3.5 text-(--text-muted)"
                        strokeWidth={2.5}
                    />
                    <span>Coin History</span>
                    <span className="rounded-full border border-(--border-ink)/20 bg-(--bg-cream) px-2 py-0.5 text-[11px] font-bold text-(--text-muted)">
                        {entries.length}
                    </span>
                </span>
                <ChevronDown
                    className={`h-4 w-4 text-(--text-muted) transition-transform duration-150 ${
                        expanded ? "rotate-180" : ""
                    }`}
                    strokeWidth={2.5}
                />
            </button>

            {expanded && (
                <div
                    data-testid="piggy-history-panel"
                    className="mt-2 space-y-2 text-left"
                >
                    {error && (
                        <Alert variant="danger" title="Delete failed">
                            {error}
                        </Alert>
                    )}

                    {entries.length === 0 ? (
                        <p className="py-3 text-center text-xs text-(--text-muted)">
                            No coins dropped yet.
                        </p>
                    ) : (
                        <>
                            <div className="space-y-2">
                                {pageEntries.map((coin) => {
                                    const who = coin.member_id
                                        ? (memberMap.get(coin.member_id) ??
                                          "Member")
                                        : "Household";
                                    const dateStr = formatDisplayDate(
                                        coin.created_at,
                                    );
                                    return (
                                        <div
                                            key={coin.id}
                                            data-testid={`coin-history-row-${coin.id}`}
                                            className="flex items-center gap-3 rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) px-3 py-2"
                                        >
                                            <div className="min-w-0 flex-1 space-y-0.5">
                                                <p className="text-sm font-black text-(--text-ink)">
                                                    <CurrencyText
                                                        amount={coin.amount}
                                                        tone="positive"
                                                    />
                                                </p>
                                                {coin.note && (
                                                    <p className="text-xs text-(--text-ink)">
                                                        <TruncatedText
                                                            text={coin.note}
                                                        />
                                                    </p>
                                                )}
                                                <MetaList
                                                    items={[who, dateStr]}
                                                    className="text-2xs text-(--text-muted)"
                                                />
                                            </div>
                                            {canDeleteCoins && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    aria-label="Delete coin entry"
                                                    isLoading={
                                                        deletingId === coin.id
                                                    }
                                                    onClick={() =>
                                                        setConfirmCoin(coin)
                                                    }
                                                    className="shrink-0 text-(--text-muted) hover:text-rose-600"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {totalPages > 1 && (
                                <div
                                    data-testid="piggy-history-pagination"
                                    className="flex items-center justify-between gap-2 pt-1"
                                >
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        disabled={safePage === 0}
                                        leftIcon={
                                            <ChevronLeft className="h-3.5 w-3.5" />
                                        }
                                        data-testid="piggy-history-prev"
                                        onClick={() =>
                                            setPage((p) => Math.max(0, p - 1))
                                        }
                                    >
                                        Prev
                                    </Button>
                                    <span className="text-xs font-bold text-(--text-muted)">
                                        {safePage + 1} / {totalPages}
                                    </span>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        disabled={safePage >= totalPages - 1}
                                        rightIcon={
                                            <ChevronRight className="h-3.5 w-3.5" />
                                        }
                                        data-testid="piggy-history-next"
                                        onClick={() =>
                                            setPage((p) =>
                                                Math.min(totalPages - 1, p + 1),
                                            )
                                        }
                                    >
                                        Next
                                    </Button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
            <ConfirmModal
                isOpen={Boolean(confirmCoin)}
                onClose={() => setConfirmCoin(null)}
                onConfirm={handleConfirmDelete}
                title="Delete Coin"
                confirmLabel="Delete"
                variant="danger"
            >
                {confirmCoin && (
                    <p className="text-sm text-(--text-muted)">
                        Remove this{" "}
                        <span className="font-bold text-(--text-ink)">
                            <CurrencyText amount={confirmCoin.amount} />
                        </span>{" "}
                        deposit from coin history?
                    </p>
                )}
            </ConfirmModal>
        </div>
    );
}
