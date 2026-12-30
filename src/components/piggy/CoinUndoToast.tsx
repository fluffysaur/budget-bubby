/**
 * Transient toast shown after dropping a coin, allowing 1-tap Undo.
 */

import { useEffect, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { fadeRise } from "../../lib/motion";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";

export interface DroppedCoinToastData {
    coinId: string;
    piggyName: string;
    amount: number;
}

export interface CoinUndoToastProps {
    toast: DroppedCoinToastData | null;
    onUndo: (coinId: string) => Promise<void>;
    onDismiss: () => void;
}

export function CoinUndoToast({
    toast,
    onUndo,
    onDismiss,
}: CoinUndoToastProps) {
    const [isUndoing, setIsUndoing] = useState(false);

    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(onDismiss, 5000);
        return () => window.clearTimeout(timer);
    }, [toast, onDismiss]);

    const handleUndo = async () => {
        if (!toast || isUndoing) return;
        setIsUndoing(true);
        try {
            await onUndo(toast.coinId);
            onDismiss();
        } finally {
            setIsUndoing(false);
        }
    };

    return (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 z-50 flex justify-center px-4">
            <AnimatePresence>
                {toast && (
                    <m.div
                        key={toast.coinId}
                        {...fadeRise}
                        role="status"
                        data-testid="coin-undo-toast"
                        className="pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-[22px] border border-(--border-slab) bg-(--bg-card) px-3.5 py-2.5 shadow-dock"
                    >
                        <div className="min-w-0 flex-1 text-xs">
                            <p className="font-semibold text-(--text-ink)">
                                Dropped <CurrencyText amount={toast.amount} />
                            </p>
                            <p className="text-(--text-muted)">
                                <TruncatedText text={toast.piggyName} />
                            </p>
                        </div>
                        <Button
                            variant="butter"
                            size="sm"
                            isLoading={isUndoing}
                            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                            onClick={() => void handleUndo()}
                            className="shrink-0"
                        >
                            Undo
                        </Button>
                        <button
                            type="button"
                            aria-label="Dismiss"
                            onClick={onDismiss}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-(--text-muted) hover:bg-(--bg-cream) hover:text-(--text-ink) cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );
}
