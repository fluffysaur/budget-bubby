/**
 * Modal showing a piggy bank's coin drop log, with optional delete for active piggies.
 */

import { useMemo, useState } from "react";
import { Coins, Trash2 } from "lucide-react";
import type {
    HouseholdMember,
    PiggyBank,
    PiggyCoin,
} from "../../types/finance";
import { formatDisplayDate } from "../../lib/dateUtils";
import { Alert } from "../ui/Alert";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { TruncatedText } from "../ui/TruncatedText";

export interface PiggyHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    piggy: PiggyBank | null;
    coins: readonly PiggyCoin[];
    members: readonly HouseholdMember[];
    canDeleteCoins: boolean;
    onDeleteCoin: (coinId: string) => Promise<void>;
}

export function PiggyHistoryModal({
    isOpen,
    onClose,
    piggy,
    coins,
    members,
    canDeleteCoins,
    onDeleteCoin,
}: PiggyHistoryModalProps) {
    const [confirmCoin, setConfirmCoin] = useState<PiggyCoin | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const memberMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const m of members) {
            map.set(m.id, m.display_name);
        }
        return map;
    }, [members]);

    const entries = useMemo(() => {
        if (!piggy) return [];
        return coins
            .filter((c) => c.piggy_id === piggy.id)
            .slice()
            .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    }, [coins, piggy]);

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

    const allowDelete = canDeleteCoins && Boolean(piggy && !piggy.smashed_at);

    return (
        <>
        <AnimatedModal
            isOpen={isOpen && Boolean(piggy)}
            onClose={onClose}
            maxWidth="max-w-md"
            ariaLabel="Coin History"
        >
            <ModalHeader
                title="Coin History"
                subtitle={piggy ? piggy.name : undefined}
                icon={
                    <Coins
                        className="h-4.5 w-4.5 text-(--text-ink)"
                        strokeWidth={2.5}
                    />
                }
                iconBgColor="bg-(--pastel-butter-light)"
                onClose={onClose}
            />
            <ModalBody>
                {error && (
                    <Alert variant="danger" title="Delete failed">
                        {error}
                    </Alert>
                )}

                {entries.length === 0 ? (
                    <p className="py-6 text-center text-sm text-(--text-muted)">
                        No coins dropped yet.
                    </p>
                ) : (
                    <div className="space-y-2.5">
                        {entries.map((coin) => {
                            const who = coin.member_id
                                ? (memberMap.get(coin.member_id) ?? "Member")
                                : "Household";
                            const dateStr = formatDisplayDate(coin.created_at);
                            return (
                                <div
                                    key={coin.id}
                                    data-testid={`coin-history-row-${coin.id}`}
                                    className="flex items-center gap-3 rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) px-3 py-2.5"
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
                                                <TruncatedText text={coin.note} />
                                            </p>
                                        )}
                                        <MetaList
                                            items={[who, dateStr]}
                                            className="text-2xs text-(--text-muted)"
                                        />
                                    </div>
                                    {allowDelete && (
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label="Delete coin entry"
                                            isLoading={deletingId === coin.id}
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
                )}
            </ModalBody>
            <ModalFooter>
                <Button variant="secondary" size="sm" onClick={onClose}>
                    Done
                </Button>
            </ModalFooter>
        </AnimatedModal>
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
        </>
    );
}
