/**
 * DropCoinModal Component
 * Clean drawer/modal triggered by the single Add Coin / Add button on Piggy Bank cards.
 */

import { useEffect, useState, type FormEvent } from "react";
import { Coins } from "lucide-react";
import { Alert } from "../ui/Alert";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { CurrencyInput } from "../ui/CurrencyInput";
import { TruncatedText } from "../ui/TruncatedText";
import { PiggyArt } from "./PiggyArt";
import { dropCoinSchema } from "../../lib/schemas/piggy";
import { firstIssue } from "../../lib/schemas/issues";

export interface DropCoinModalProps {
    isOpen: boolean;
    piggyName: string;
    isFull?: boolean;
    onClose: () => void;
    onDrop: (amount: number) => Promise<void> | void;
}

export function DropCoinModal({
    isOpen,
    piggyName,
    isFull = false,
    onClose,
    onDrop,
}: DropCoinModalProps) {
    const [amount, setAmount] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setAmount("");
            setError(null);
            setIsSubmitting(false);
        }
    }, [isOpen, piggyName]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const result = dropCoinSchema.safeParse(amount);
        if (!result.success) {
            setError(firstIssue(result.error));
            return;
        }
        const parsed = result.data;
        setError(null);
        setIsSubmitting(true);
        try {
            const rounded = Math.round(parsed * 100) / 100;
            await onDrop(rounded);
            onClose();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not drop coin",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-sm"
            ariaLabel="Drop coin"
        >
            <form onSubmit={(e) => void handleSubmit(e)}>
                <ModalHeader
                    title="Drop Coin"
                    icon={<Coins className="h-4.5 w-4.5 text-(--text-ink)" />}
                    iconBgColor="bg-(--pastel-butter-light)"
                    onClose={onClose}
                />
                <ModalBody>
                    <div className="flex items-center gap-3 rounded-2xl bg-(--bg-cream) px-3 py-2">
                        <PiggyArt
                            mood={isFull ? "full" : "idle"}
                            size="sm"
                            className="h-12 w-12 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-(--text-muted)">
                                Drop coins into
                            </p>
                            <p className="text-sm font-black font-display text-(--text-ink)">
                                <TruncatedText text={piggyName} />
                            </p>
                        </div>
                    </div>

                    {error && (
                        <Alert variant="danger" title="Invalid coin">
                            {error}
                        </Alert>
                    )}

                    <div className="space-y-1.5">
                        <label
                            htmlFor="piggy-drop-amount"
                            className="block text-xs font-bold uppercase tracking-wider text-(--text-muted)"
                        >
                            Amount
                        </label>
                        <CurrencyInput
                            id="piggy-drop-amount"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            min="0.01"
                            autoFocus
                            required
                        />
                    </div>
                </ModalBody>
                <ModalFooter>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        isLoading={isSubmitting}
                        data-testid="confirm-drop-coin-btn"
                    >
                        Drop Coin
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}
