/**
 * HaircutSettingsModal: edits the household investment haircut (how much
 * investments are discounted for goals due inside a window). Household
 * settings, shared by everyone on the plan. Roadmap decision 3.
 */

import { useEffect, useState, type FormEvent } from "react";
import { Percent } from "lucide-react";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { useUpdateHouseholdSettingsMutation } from "../../hooks/finance/budget";
import {
    DEFAULT_HAIRCUT_PERCENT,
    DEFAULT_HAIRCUT_WINDOW_MONTHS,
    MAX_HAIRCUT_WINDOW_MONTHS,
} from "../../lib/roadmap/goalSettings";
import { haircutFormSchema } from "../../lib/schemas/goals";
import { useFieldErrors } from "../../hooks/useFieldErrors";

export interface HaircutSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Current discount as a 0-1 fraction. */
    haircutPct: number;
    haircutMonths: number;
}

const INLINE_FIELDS = ["pct", "months"] as const;

export function HaircutSettingsModal({
    isOpen,
    onClose,
    haircutPct,
    haircutMonths,
}: HaircutSettingsModalProps) {
    const mutation = useUpdateHouseholdSettingsMutation();
    const [pct, setPct] = useState("");
    const [months, setMonths] = useState("");
    const [error, setError] = useState<string | null>(null);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    useEffect(() => {
        if (!isOpen) return;
        setPct(String(Math.round(haircutPct * 1000) / 10));
        setMonths(String(haircutMonths));
        setError(null);
        resetErrors();
    }, [isOpen, haircutPct, haircutMonths, resetErrors]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const parsed = haircutFormSchema.safeParse({ pct, months });
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();
        const { pct: p, months: m } = parsed.data;
        try {
            await mutation.mutateAsync({
                investment_haircut_pct: p,
                investment_haircut_months: m,
            });
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't save");
        }
    };

    const resetDefaults = () => {
        setPct(String(DEFAULT_HAIRCUT_PERCENT));
        setMonths(String(DEFAULT_HAIRCUT_WINDOW_MONTHS));
        resetErrors();
    };

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-sm">
            <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    id="haircut-modal-title"
                    title="Investment Haircut"
                    icon={<Percent className="h-4.5 w-4.5" strokeWidth={2.5} />}
                    iconBgColor="bg-(--pastel-mint-light)"
                    onClose={onClose}
                />
                <ModalBody>
                    {(error ?? fieldErrors.formError) && (
                        <Alert variant="danger">
                            {error ?? fieldErrors.formError}
                        </Alert>
                    )}
                    <p className="text-xs text-(--text-muted)">
                        Investments can drop before you sell, so near goals
                        count them at a discount.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                        <Input
                            id="haircut-pct"
                            label="Discount %"
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={100}
                            step="any"
                            mono
                            value={pct}
                            onChange={(e) => {
                                setPct(e.target.value);
                                clearErrors("pct");
                            }}
                            error={errors.pct}
                        />
                        <Input
                            id="haircut-months"
                            label="Within months"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={MAX_HAIRCUT_WINDOW_MONTHS}
                            step={1}
                            mono
                            value={months}
                            onChange={(e) => {
                                setMonths(e.target.value);
                                clearErrors("months");
                            }}
                            error={errors.months}
                        />
                    </div>
                    <p className="text-xs text-(--text-muted)">
                        Shared by your household.
                    </p>
                </ModalBody>
                <ModalFooter>
                    <Button
                        variant="ghost"
                        onClick={resetDefaults}
                        disabled={mutation.isPending}
                    >
                        Defaults
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        isLoading={mutation.isPending}
                        disabled={mutation.isPending}
                    >
                        Save
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}

export default HaircutSettingsModal;
