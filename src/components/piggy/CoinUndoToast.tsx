/**
 * Transient toast shown after dropping a coin, allowing 1-tap Undo.
 */

import { CurrencyText } from "../ui/CurrencyText";
import { UndoToast } from "../ui/UndoToast";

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
    return (
        <UndoToast
            data-testid="coin-undo-toast"
            toast={
                toast && {
                    id: toast.coinId,
                    title: (
                        <>
                            Dropped <CurrencyText amount={toast.amount} />
                        </>
                    ),
                    subtitle: toast.piggyName,
                }
            }
            onUndo={onUndo}
            onDismiss={onDismiss}
        />
    );
}
