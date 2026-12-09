import React, { useEffect, useMemo, useState } from "react";
import { Target } from "lucide-react";
import type { HouseholdMember, MilesGoal } from "../../../types/finance";
import { AIRLINE_PROGRAMS } from "../../../lib/milesPresets";
import { formatMilesCount } from "../../../lib/milesMath";
import {
    getCabinLabel,
    getGoalSuggestions,
    type MilesGoalDraft,
} from "../../../lib/milesGoalSuggestions";
import {
    useAddMilesGoalMutation,
    useUpdateMilesGoalMutation,
} from "../../../hooks/finance/miles";
import {
    Alert,
    AnimatedModal,
    Badge,
    Button,
    Input,
    ModalBody,
    ModalFooter,
    ModalHeader,
    Select,
    StackedBar,
    Textarea,
    TruncatedText,
    memberToSelectOption,
} from "../../ui";
import { milesGoalFormSchema } from "../../../lib/schemas/miles";
import { useFieldErrors } from "../../../hooks/useFieldErrors";

export type { MilesGoalDraft };

export interface AddEditMilesGoalModalProps {
    isOpen: boolean;
    onClose: () => void;
    members: HouseholdMember[];
    goalToEdit?: MilesGoal | null;
    initialDraft?: MilesGoalDraft | null;
    defaultOwnerId?: string | null;
    defaultAirline?: string | null;
    /** Convertible miles per airline code, for the suggestions. */
    milesByAirline?: ReadonlyMap<string, number>;
    /** Travellers the suggestions assume (2 in household view). */
    suggestionPassengers?: 1 | 2;
}

const EMPTY_MILES: ReadonlyMap<string, number> = new Map();

const HOUSEHOLD_SCOPE_VALUE = "__household__";

const INLINE_FIELDS = ["name", "targetMiles"] as const;

export function AddEditMilesGoalModal({
    isOpen,
    onClose,
    members,
    goalToEdit = null,
    initialDraft = null,
    defaultOwnerId = null,
    defaultAirline = "KF",
    milesByAirline = EMPTY_MILES,
    suggestionPassengers = 1,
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
    const [pickedTierId, setPickedTierId] = useState<string | null>(null);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    const airlineOptions = useMemo(
        () =>
            AIRLINE_PROGRAMS.map((a) => {
                const held = milesByAirline.get(a.code) ?? 0;
                return {
                    value: a.code,
                    label: a.shortName,
                    subtitle:
                        held > 0 ? `${formatMilesCount(held)} miles` : a.name,
                };
            }),
        [milesByAirline],
    );

    // Fresh adds only: a Set Goal shortcut or an edit already has a trip.
    const showSuggestions = !goalToEdit && !initialDraft;
    const suggestions = useMemo(
        () =>
            showSuggestions
                ? getGoalSuggestions({
                      airlineCode: targetAirline,
                      convertibleMiles: milesByAirline.get(targetAirline) ?? 0,
                      passengers: suggestionPassengers,
                      ownerId: null,
                  })
                : [],
        [showSuggestions, targetAirline, milesByAirline, suggestionPassengers],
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
        resetErrors();
        setPickedTierId(null);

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
    }, [
        isOpen,
        goalToEdit,
        initialDraft,
        defaultOwnerId,
        defaultAirline,
        resetErrors,
    ]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        const parsed = milesGoalFormSchema.safeParse({ name, targetMiles });
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();
        const parsedMiles = parsed.data.targetMiles;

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
                noValidate
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    title={goalToEdit ? "Edit Goal" : "Add Goal"}
                    icon={<Target className="h-5 w-5" />}
                    iconBgColor="bg-(--pastel-lilac-light)"
                    onClose={onClose}
                />
                <ModalBody className="space-y-4">
                    {(error ?? fieldErrors.formError) && (
                        <Alert variant="danger" title="Check Details">
                            {error ?? fieldErrors.formError}
                        </Alert>
                    )}

                    <Select
                        label="Target Airline"
                        value={targetAirline}
                        onValueChange={(code) => {
                            setTargetAirline(code);
                            setPickedTierId(null);
                        }}
                        options={airlineOptions}
                    />

                    {suggestions.length > 0 && (
                        <section
                            aria-label="Suggested goals"
                            className="space-y-2"
                            data-testid="miles-goal-suggestions"
                        >
                            <div className="flex items-center gap-2">
                                <h3 className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                    Suggested
                                </h3>
                                <span className="shrink-0 text-xs font-bold text-(--text-muted)">
                                    {suggestionPassengers === 2
                                        ? "Return for 2"
                                        : "Return"}
                                </span>
                            </div>
                            {suggestions.map(({ tier, draft }) => {
                                const picked = pickedTierId === tier.id;
                                return (
                                    <button
                                        key={tier.id}
                                        type="button"
                                        aria-pressed={picked}
                                        onClick={() => {
                                            setPickedTierId(tier.id);
                                            setName(draft.name);
                                            setTargetMiles(
                                                String(draft.target_miles),
                                            );
                                            setNotes(draft.notes ?? "");
                                            resetErrors();
                                        }}
                                        className={`w-full cursor-pointer space-y-1.5 rounded-xl border-2 bg-(--bg-card) p-3 text-left shadow-cute-sm transition-colors hover:bg-(--bg-cream) ${
                                            picked
                                                ? "border-(--pastel-lilac-dark) ring-2 ring-(--pastel-lilac)"
                                                : "border-(--border-ink)"
                                        }`}
                                    >
                                        <span className="flex items-center gap-2">
                                            <span className="min-w-0 flex-1">
                                                <TruncatedText
                                                    text={`${tier.region} ${getCabinLabel(tier)}`}
                                                    className="text-sm font-bold text-(--text-ink)"
                                                />
                                            </span>
                                            <span className="shrink-0 font-display text-sm font-black tabular-nums text-(--text-ink)">
                                                {formatMilesCount(
                                                    tier.requiredMiles,
                                                )}
                                            </span>
                                        </span>
                                        <span className="flex items-center gap-2">
                                            <span className="min-w-0 flex-1 truncate text-xs text-(--text-muted)">
                                                {tier.sampleRoutes}
                                            </span>
                                            <Badge
                                                variant={
                                                    tier.unlocked
                                                        ? "mint"
                                                        : "slate"
                                                }
                                                size="sm"
                                                className="shrink-0 tabular-nums"
                                            >
                                                {tier.unlocked
                                                    ? "Unlocked"
                                                    : `${formatMilesCount(tier.shortfall)} to go`}
                                            </Badge>
                                        </span>
                                        <StackedBar
                                            size="xs"
                                            total={tier.requiredMiles}
                                            ariaLabel={`${tier.progressPercent}% of ${tier.region} ${getCabinLabel(tier)}`}
                                            segments={[
                                                {
                                                    id: "held",
                                                    label: "Miles held",
                                                    value: Math.min(
                                                        tier.requiredMiles,
                                                        tier.requiredMiles -
                                                            tier.shortfall,
                                                    ),
                                                    tone: tier.unlocked
                                                        ? "mint"
                                                        : "lilac",
                                                },
                                            ]}
                                        />
                                    </button>
                                );
                            })}
                        </section>
                    )}

                    <Input
                        label="Goal Title"
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value);
                            clearErrors("name");
                        }}
                        error={errors.name}
                        placeholder="e.g. Tokyo Business for 2"
                        required
                    />

                    <div className="grid grid-cols-1 gap-3">
                        <Input
                            label="Target Miles"
                            type="number"
                            min="1"
                            step="1"
                            mono
                            value={targetMiles}
                            onChange={(e) => {
                                setTargetMiles(e.target.value);
                                clearErrors("targetMiles");
                            }}
                            error={errors.targetMiles}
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
