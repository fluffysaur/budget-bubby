import React, { useEffect, useMemo, useState } from "react";
import { Target } from "lucide-react";
import type { HouseholdMember, MilesGoal } from "../../../types/finance";
import { AIRLINE_PROGRAMS } from "../../../lib/milesPresets";
import {
    useAddMilesGoalMutation,
    useUpdateMilesGoalMutation,
} from "../../../hooks/finance/miles";
import {
    Alert,
    AnimatedModal,
    Button,
    Input,
    ModalBody,
    ModalFooter,
    ModalHeader,
    Select,
    Textarea,
    memberToSelectOption,
} from "../../ui";

export interface MilesGoalDraft {
    name: string;
    target_airline: string;
    target_miles: number;
    owner_id?: string | null;
    notes?: string | null;
}

export interface AddEditMilesGoalModalProps {
    isOpen: boolean;
    onClose: () => void;
    members: HouseholdMember[];
    goalToEdit?: MilesGoal | null;
    initialDraft?: MilesGoalDraft | null;
    defaultOwnerId?: string | null;
    defaultAirline?: string | null;
}

const HOUSEHOLD_SCOPE_VALUE = "__household__";

export function AddEditMilesGoalModal({
    isOpen,
    onClose,
    members,
    goalToEdit = null,
    initialDraft = null,
    defaultOwnerId = null,
    defaultAirline = "KF",
}: AddEditMilesGoalModalProps) {
    const addGoalMutation = useAddMilesGoalMutation();
    const updateGoalMutation = useUpdateMilesGoalMutation();

    const [name, setName] = useState("");
    const [targetAirline, setTargetAirline] = useState("KF");
    const [targetMiles, setTargetMiles] = useState("");
    const [ownerScope, setOwnerScope] = useState<string>(HOUSEHOLD_SCOPE_VALUE);
    const [targetDate, setTargetDate] = useState("");
    const [notes, setNotes] = useState("");
    const [error, setError] = useState<string | null>(null);

    const airlineOptions = useMemo(
        () =>
            AIRLINE_PROGRAMS.map((a) => ({
                value: a.code,
                label: a.shortName,
                subtitle: a.name,
            })),
        [],
    );

    const scopeOptions = useMemo(
        () => [
            {
                value: HOUSEHOLD_SCOPE_VALUE,
                label: "Household",
                subtitle: "Counts all partners' convertible miles",
            },
            ...members.map((m) => memberToSelectOption(m)),
        ],
        [members],
    );

    useEffect(() => {
        if (!isOpen) return;
        setError(null);

        if (goalToEdit) {
            setName(goalToEdit.name);
            setTargetAirline(goalToEdit.target_airline);
            setTargetMiles(String(goalToEdit.target_miles));
            setOwnerScope(goalToEdit.owner_id ?? HOUSEHOLD_SCOPE_VALUE);
            setTargetDate(goalToEdit.target_date ?? "");
            setNotes(goalToEdit.notes ?? "");
            return;
        }

        if (initialDraft) {
            setName(initialDraft.name);
            setTargetAirline(initialDraft.target_airline);
            setTargetMiles(String(initialDraft.target_miles));
            setOwnerScope(
                initialDraft.owner_id ??
                    defaultOwnerId ??
                    HOUSEHOLD_SCOPE_VALUE,
            );
            setTargetDate("");
            setNotes(initialDraft.notes ?? "");
            return;
        }

        setName("");
        setTargetAirline(defaultAirline || "KF");
        setTargetMiles("");
        setOwnerScope(defaultOwnerId ?? HOUSEHOLD_SCOPE_VALUE);
        setTargetDate("");
        setNotes("");
    }, [isOpen, goalToEdit, initialDraft, defaultOwnerId, defaultAirline]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!name.trim()) {
            setError("Enter a goal title.");
            return;
        }
        const parsedMiles = Number(targetMiles);
        if (!Number.isFinite(parsedMiles) || parsedMiles <= 0) {
            setError("Target miles must be greater than 0.");
            return;
        }

        const payload = {
            name: name.trim(),
            target_airline: targetAirline,
            target_miles: Math.round(parsedMiles),
            owner_id: ownerScope === HOUSEHOLD_SCOPE_VALUE ? null : ownerScope,
            target_date: targetDate.trim() || null,
            notes: notes.trim() || null,
        };

        try {
            if (goalToEdit) {
                await updateGoalMutation.mutateAsync({
                    id: goalToEdit.id,
                    updates: payload,
                });
            } else {
                await addGoalMutation.mutateAsync(payload);
            }
            onClose();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not save goal.",
            );
        }
    };

    const isSubmitting =
        addGoalMutation.isPending || updateGoalMutation.isPending;

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-md">
            <form
                onSubmit={handleSubmit}
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    title={goalToEdit ? "Edit Goal" : "Add Goal"}
                    icon={<Target className="h-5 w-5" />}
                    iconBgColor="bg-(--pastel-lilac-light)"
                    onClose={onClose}
                />
                <ModalBody className="space-y-4">
                    {error && (
                        <Alert variant="danger" title="Check Details">
                            {error}
                        </Alert>
                    )}

                    <Input
                        label="Goal Title"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Tokyo Business for 2"
                        required
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                            label="Target Airline"
                            value={targetAirline}
                            onValueChange={setTargetAirline}
                            options={airlineOptions}
                        />
                        <Input
                            label="Target Miles"
                            type="number"
                            min="1"
                            step="1"
                            mono
                            value={targetMiles}
                            onChange={(e) => setTargetMiles(e.target.value)}
                            placeholder="208000"
                            required
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                            label="Scope"
                            value={ownerScope}
                            onValueChange={setOwnerScope}
                            options={scopeOptions}
                        />
                        <Input
                            label="Target Date"
                            type="date"
                            value={targetDate}
                            onChange={(e) => setTargetDate(e.target.value)}
                        />
                    </div>

                    <Textarea
                        label="Notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={2}
                        placeholder="Optional cabin or route notes"
                    />
                </ModalBody>
                <ModalFooter>
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        isLoading={isSubmitting}
                    >
                        {goalToEdit ? "Save Goal" : "Create Goal"}
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}
