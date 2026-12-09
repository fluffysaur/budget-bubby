/**
 * MarkCardPaidModal
 * Quick "Mark Paid" flow for a credit card cycle: confirm the amount paid and
 * record the payment. Creates the statement row if it was never logged.
 */

import { useState, type FormEvent } from "react";
import { CheckCircle2, ExternalLink } from "lucide-react";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Alert } from "../ui/Alert";
import { financeService } from "../../services/financeService";
import { feedback } from "../../lib/delight/feedback";
import { formatDisplayDate } from "../../lib/dateUtils";
import { getBankDeepLink, openBankApp } from "../../lib/bankDeepLinks";
import type { CardCycle } from "../../lib/creditCardCycles";
import { statementAmountSchema } from "../../lib/schemas/accounts";
import { useFieldErrors } from "../../hooks/useFieldErrors";

export interface MarkCardPaidModalProps {
    /** Cycle being paid; the modal is closed when null. */
    cycle: CardCycle | null;
    onClose: () => void;
    /** Called after the payment is saved. */
    onPaid: () => void;
}

// The amount schema is a bare value, so its issue has no path ("_form").
const INLINE_FIELDS = ["_form"] as const;

export function MarkCardPaidModal({
    cycle,
    onClose,
    onPaid,
}: MarkCardPaidModalProps) {
    return (
        <AnimatedModal
            isOpen={cycle !== null}
            onClose={onClose}
            maxWidth="max-w-sm"
        >
            {cycle && (
                <MarkCardPaidForm
                    key={cycle.key}
                    cycle={cycle}
                    onClose={onClose}
                    onPaid={onPaid}
                />
            )}
        </AnimatedModal>
    );
}

function MarkCardPaidForm({
    cycle,
    onClose,
    onPaid,
}: {
    cycle: CardCycle;
    onClose: () => void;
    onPaid: () => void;
}) {
    const [amount, setAmount] = useState<string>(
        cycle.amount !== null ? String(cycle.amount) : "",
    );
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    const bankConfig = getBankDeepLink(cycle.card.bank);

    const handleQuickZero = () => {
        setAmount("0");
        setError(null);
        resetErrors();
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const result = statementAmountSchema.safeParse(amount);
        if (!result.success) {
            fieldErrors.report(
                result.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();
        const parsed = result.data;
        setError(null);
        setSaving(true);
        try {
            const isZero = parsed === 0;
            const defaultNotes = isZero ? "No spend" : null;
            await financeService.upsertCreditCardStatement({
                card_id: cycle.card.id,
                month: cycle.month,
                statement_amount: Math.round(parsed * 100) / 100,
                due_date: cycle.dueDate,
                notes: cycle.statement?.notes ?? defaultNotes,
                is_paid: true,
                paid_at: new Date().toISOString(),
                amount_paid: null,
            });
            feedback.milestone("bill-paid", {
                dedupeKey: `bill-paid:${cycle.card.id}:${cycle.month}`,
            });
            onPaid();
            onClose();
        } catch (err: unknown) {
            setError(
                err instanceof Error ? err.message : "Failed to save payment",
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <form
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col min-h-0 flex-1 overflow-hidden"
        >
            <ModalHeader
                title="Mark Paid"
                subtitle={`${cycle.card.name} • Due ${formatDisplayDate(cycle.dueDate)}`}
                icon={<CheckCircle2 className="h-5 w-5" strokeWidth={2.5} />}
                iconBgColor="bg-(--pastel-mint)"
                onClose={onClose}
            />
            <ModalBody className="p-5 space-y-4">
                {(error ?? fieldErrors.formError) && (
                    <Alert variant="danger">
                        {error ?? fieldErrors.formError}
                    </Alert>
                )}

                {bankConfig && (
                    <button
                        type="button"
                        onClick={() => openBankApp(cycle.card.bank)}
                        aria-label={`Open ${bankConfig.bankName} app`}
                        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) p-3 text-left shadow-cute-sm transition-press cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block text-xs font-bold text-(--text-ink)">
                                Check statement in {bankConfig.bankName}
                            </span>
                            <span className="block truncate text-[11px] font-medium text-(--text-muted)">
                                Open mobile app or portal
                            </span>
                        </span>
                        <ExternalLink
                            className="h-4 w-4 shrink-0 text-(--text-ink)"
                            strokeWidth={2.5}
                        />
                    </button>
                )}

                <div className="space-y-2">
                    <Input
                        id="paid-amount"
                        label="Amount Paid"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        mono
                        value={amount}
                        onChange={(e) => {
                            setAmount(e.target.value);
                            clearErrors("_form");
                        }}
                        error={errors._form}
                        placeholder="e.g. 842.50"
                        required
                        autoFocus
                    />
                    <div className="flex items-center justify-between pt-1">
                        <span className="text-xs font-bold text-(--text-muted)">
                            Card had no activity?
                        </span>
                        <button
                            type="button"
                            onClick={handleQuickZero}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-black rounded-lg border-2 border-(--border-ink) bg-(--pastel-lilac) hover:bg-(--bg-card) active:translate-x-0.5 active:translate-y-0.5 text-(--text-on-pastel) shadow-cute-sm transition-press cursor-pointer"
                        >
                            $0 (No Spend)
                        </button>
                    </div>
                </div>
            </ModalBody>
            <ModalFooter className="justify-end gap-2">
                <Button variant="secondary" type="button" onClick={onClose}>
                    Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Mark Paid"}
                </Button>
            </ModalFooter>
        </form>
    );
}
