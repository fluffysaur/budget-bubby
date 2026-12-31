/**
 * Modal for creating a new Piggy Bank or editing an active piggy's name and target.
 */

import { useEffect, useState, type FormEvent } from "react";
import { PiggyBank as PiggyIcon, User, Users } from "lucide-react";
import type {
    CreatePiggyBankInput,
    PiggyBank,
    UpdatePiggyBankInput,
} from "../../types/finance";
import { Alert } from "../ui/Alert";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { CurrencyInput } from "../ui/CurrencyInput";
import { Input } from "../ui/Input";
import { piggyFormSchema } from "../../lib/schemas/piggy";
import { isTouchDevice } from "../../lib/keypad";
import { useFieldErrors } from "../../hooks/useFieldErrors";

export interface AddEditPiggyModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialPiggy?: PiggyBank | null;
    currentMemberId: string | null;
    defaultIsShared?: boolean;
    onCreate: (input: CreatePiggyBankInput) => Promise<void>;
    onUpdate: (id: string, updates: UpdatePiggyBankInput) => Promise<void>;
}

const INLINE_FIELDS = ["name", "target"] as const;

export function AddEditPiggyModal({
    isOpen,
    onClose,
    initialPiggy = null,
    currentMemberId,
    defaultIsShared = true,
    onCreate,
    onUpdate,
}: AddEditPiggyModalProps) {
    const isEdit = Boolean(initialPiggy);
    const [name, setName] = useState("");
    const [target, setTarget] = useState("");
    const [isShared, setIsShared] = useState(defaultIsShared);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    useEffect(() => {
        if (!isOpen) return;
        if (initialPiggy) {
            setName(initialPiggy.name);
            setTarget(String(initialPiggy.target_amount));
            setIsShared(initialPiggy.owner_id === null);
        } else {
            setName("");
            setTarget("");
            setIsShared(defaultIsShared);
        }
        setError(null);
        resetErrors();
    }, [isOpen, initialPiggy, defaultIsShared, resetErrors]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const parsed = piggyFormSchema.safeParse({
            name,
            target,
            hasOwner: isEdit || isShared || Boolean(currentMemberId),
        });
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();
        const { name: trimmedName, target: parsedTarget } = parsed.data;
        setError(null);
        setIsSubmitting(true);
        try {
            const roundedTarget = Math.round(parsedTarget * 100) / 100;
            if (initialPiggy) {
                await onUpdate(initialPiggy.id, {
                    name: trimmedName,
                    target_amount: roundedTarget,
                });
            } else {
                await onCreate({
                    name: trimmedName,
                    target_amount: roundedTarget,
                    owner_id: isShared ? null : currentMemberId,
                });
            }
            onClose();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not save piggy",
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-md"
            ariaLabel={isEdit ? "Edit Piggy" : "New Piggy"}
        >
            <form onSubmit={(e) => void handleSubmit(e)} noValidate>
                <ModalHeader
                    title={isEdit ? "Edit Piggy" : "New Piggy"}
                    icon={
                        <PiggyIcon
                            className="h-4.5 w-4.5 text-(--text-ink)"
                            strokeWidth={2.5}
                        />
                    }
                    iconBgColor="bg-(--pastel-pink-light)"
                    onClose={onClose}
                />
                <ModalBody>
                    {(error ?? fieldErrors.formError) && (
                        <Alert variant="danger" title="Check details">
                            {error ?? fieldErrors.formError}
                        </Alert>
                    )}

                    <div className="space-y-1.5">
                        <label
                            htmlFor="piggy-name-input"
                            className="block text-xs font-bold uppercase tracking-wider text-(--text-muted)"
                        >
                            Piggy name
                        </label>
                        <Input
                            id="piggy-name-input"
                            value={name}
                            onChange={(e) => {
                                setName(e.target.value);
                                clearErrors("name");
                            }}
                            error={errors.name}
                            maxLength={40}
                            placeholder="e.g. Japan Ramen Jar"
                            autoFocus={!isTouchDevice()}
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label
                            htmlFor="piggy-target-input"
                            className="block text-xs font-bold uppercase tracking-wider text-(--text-muted)"
                        >
                            Target amount
                        </label>
                        <CurrencyInput
                            id="piggy-target-input"
                            aria-label="Target amount"
                            value={target}
                            onValueChange={(v) => {
                                setTarget(v);
                                clearErrors("target");
                            }}
                            error={errors.target}
                            required
                        />
                    </div>

                    {!isEdit && (
                        <div className="space-y-1.5">
                            <span className="block text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                Owner
                            </span>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    aria-pressed={isShared}
                                    onClick={() => {
                                        setIsShared(true);
                                        clearErrors("hasOwner");
                                    }}
                                    className={`flex min-h-11 items-center justify-center gap-2 rounded-full border px-3 text-xs font-bold transition-press active:scale-[0.97] cursor-pointer ${
                                        isShared
                                            ? "border-(--peony) bg-(--pastel-lilac) text-(--text-on-pastel)"
                                            : "border-(--border-subtle) bg-(--bg-card) text-(--text-muted) hover:text-(--text-ink)"
                                    }`}
                                >
                                    <Users className="h-4 w-4 shrink-0" />
                                    <span>Shared</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={!currentMemberId}
                                    aria-pressed={!isShared}
                                    onClick={() => {
                                        setIsShared(false);
                                        clearErrors("hasOwner");
                                    }}
                                    className={`flex min-h-11 items-center justify-center gap-2 rounded-full border px-3 text-xs font-bold transition-press active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                        !isShared
                                            ? "border-(--peony) bg-(--pastel-lilac) text-(--text-on-pastel)"
                                            : "border-(--border-subtle) bg-(--bg-card) text-(--text-muted) hover:text-(--text-ink)"
                                    }`}
                                >
                                    <User className="h-4 w-4 shrink-0" />
                                    <span>Just me</span>
                                </button>
                            </div>
                        </div>
                    )}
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
                    >
                        {isEdit ? "Save Changes" : "Start Piggy"}
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}
