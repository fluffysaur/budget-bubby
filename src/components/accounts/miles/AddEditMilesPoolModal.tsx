import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Coins, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { getFadeRise } from "../../../lib/motion";
import { MilesPresetPicker } from "./MilesPresetPicker";
import type {
    HouseholdMember,
    MilesConversionRule,
    MilesPool,
    MilesPoolKind,
} from "../../../types/finance";
import {
    AIRLINE_PROGRAMS,
    getAirlineLabel,
    getPresetByKey,
} from "../../../lib/milesPresets";
import {
    useAddMilesPoolMutation,
    useUpdateMilesPoolMutation,
} from "../../../hooks/finance/miles";
import { useLoggedInMember } from "../../../hooks/useLoggedInMember";
import {
    Alert,
    AnimatedModal,
    Button,
    CollapsibleSection,
    Input,
    ModalBody,
    ModalFooter,
    ModalHeader,
    SegmentedTabs,
    Select,
    Switch,
    Textarea,
    memberToSelectOption,
} from "../../ui";
import { FIELD_LABEL_CLASS } from "../../ui/fieldStyles";
import { milesPoolFormSchema } from "../../../lib/schemas/miles";
import { useFieldErrors } from "../../../hooks/useFieldErrors";

export interface AddEditMilesPoolModalProps {
    isOpen: boolean;
    onClose: () => void;
    members: HouseholdMember[];
    poolToEdit?: MilesPool | null;
    /** Narrows the preset picker to one kind (empty-section shortcut). */
    initialKind?: MilesPoolKind | null;
    defaultOwnerId?: string;
}

const CUSTOM_PRESET_VALUE = "__custom__";
const INLINE_FIELDS = ["name", "ownerId", "balance", "expiringPoints"] as const;

type Step = "pick" | "form";

export function AddEditMilesPoolModal({
    isOpen,
    onClose,
    members,
    poolToEdit = null,
    initialKind = null,
    defaultOwnerId,
}: AddEditMilesPoolModalProps) {
    const { me } = useLoggedInMember(members);
    const addPoolMutation = useAddMilesPoolMutation();
    const updatePoolMutation = useUpdateMilesPoolMutation();

    const fallbackOwnerId = defaultOwnerId || me?.id || members[0]?.id || "";

    const [step, setStep] = useState<Step>(poolToEdit ? "form" : "pick");
    const [presetKey, setPresetKey] = useState<string>(CUSTOM_PRESET_VALUE);
    const [name, setName] = useState("");
    const [kind, setKind] = useState<MilesPoolKind>("bank_points");
    const [airlineCode, setAirlineCode] = useState<string>("KF");
    const [ownerId, setOwnerId] = useState<string>(fallbackOwnerId);
    const [unitLabel, setUnitLabel] = useState<string>("points");
    const [balance, setBalance] = useState<string>("0");
    const [neverExpires, setNeverExpires] = useState<boolean>(false);
    const [nextExpiryDate, setNextExpiryDate] = useState<string>("");
    const [expiringPoints, setExpiringPoints] = useState<string>("");
    const [notes, setNotes] = useState<string>("");
    const [conversionRules, setConversionRules] = useState<
        MilesConversionRule[]
    >([]);
    const [error, setError] = useState<string | null>(null);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;

    const memberOptions = useMemo(
        () => members.map((m) => memberToSelectOption(m)),
        [members],
    );

    const airlineOptions = useMemo(
        () =>
            AIRLINE_PROGRAMS.map((a) => ({
                value: a.code,
                label: a.shortName,
                subtitle: a.name,
            })),
        [],
    );

    useEffect(() => {
        if (!isOpen) return;
        setError(null);
        resetErrors();
        setStep(poolToEdit ? "form" : "pick");

        if (poolToEdit) {
            setPresetKey(poolToEdit.preset_key || CUSTOM_PRESET_VALUE);
            setName(poolToEdit.name);
            setKind(poolToEdit.kind);
            setAirlineCode(poolToEdit.airline_code || "KF");
            setOwnerId(poolToEdit.owner_id);
            setUnitLabel(poolToEdit.unit_label);
            setBalance(String(poolToEdit.balance));
            setNeverExpires(poolToEdit.never_expires);
            setNextExpiryDate(poolToEdit.next_expiry_date || "");
            setExpiringPoints(
                poolToEdit.expiring_points !== null &&
                    poolToEdit.expiring_points !== undefined
                    ? String(poolToEdit.expiring_points)
                    : "",
            );
            setNotes(poolToEdit.notes || "");
            setConversionRules(
                poolToEdit.conversion_rules.map((r) => ({ ...r })),
            );
            return;
        }

        setPresetKey(CUSTOM_PRESET_VALUE);
        setName("");
        setKind("bank_points");
        setAirlineCode("KF");
        setOwnerId(fallbackOwnerId);
        setUnitLabel("points");
        setBalance("");
        setNeverExpires(false);
        setNextExpiryDate("");
        setExpiringPoints("");
        setNotes("");
        setConversionRules([]);
    }, [isOpen, poolToEdit, fallbackOwnerId, resetErrors]);

    const handlePresetSelect = (selectedKey: string | null) => {
        const nextKey = selectedKey ?? CUSTOM_PRESET_VALUE;
        setPresetKey(nextKey);
        setError(null);
        resetErrors();
        setStep("form");
        const preset = getPresetByKey(nextKey);
        if (!preset) {
            setName("");
            setKind("bank_points");
            setAirlineCode("KF");
            setUnitLabel("points");
            setNeverExpires(false);
            setNotes("");
            setConversionRules([]);
            return;
        }
        setName(preset.name);
        setKind(preset.kind);
        setAirlineCode(preset.airlineCode ?? "KF");
        setUnitLabel(preset.unitLabel);
        setNeverExpires(preset.neverExpires);
        setNotes(preset.notes ?? "");
        setConversionRules(preset.conversionRules.map((r) => ({ ...r })));
    };

    const handleRuleChange = (
        index: number,
        field: keyof MilesConversionRule,
        value: string,
    ) => {
        setConversionRules((prev) =>
            prev.map((rule, i) => {
                if (i !== index) return rule;
                if (field === "airline_code" || field === "notes") {
                    return { ...rule, [field]: value };
                }
                const num = Number(value);
                return {
                    ...rule,
                    [field]: Number.isFinite(num) ? Math.max(0, num) : 0,
                };
            }),
        );
    };

    const handleAddRule = () => {
        const usedCodes = new Set(conversionRules.map((r) => r.airline_code));
        const nextAirline =
            AIRLINE_PROGRAMS.find((a) => !usedCodes.has(a.code))?.code ?? "KF";
        setConversionRules((prev) => [
            ...prev,
            {
                airline_code: nextAirline,
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 0,
            },
        ]);
    };

    const handleRemoveRule = (index: number) => {
        setConversionRules((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (step !== "form") return;
        setError(null);

        const parsed = milesPoolFormSchema.safeParse({
            name,
            ownerId,
            balance,
            expiringPoints: neverExpires ? null : expiringPoints,
        });
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();
        const { balance: parsedBalance, expiringPoints: parsedExpiring } =
            parsed.data;

        const cleanRules =
            kind === "bank_points"
                ? conversionRules.filter(
                      (r) =>
                          r.airline_code.trim() !== "" &&
                          r.points_per_mile > 0 &&
                          r.min_block_points > 0 &&
                          r.step_points > 0,
                  )
                : [];

        try {
            const payload = {
                owner_id: ownerId,
                name: name.trim(),
                kind,
                preset_key:
                    presetKey === CUSTOM_PRESET_VALUE ? null : presetKey,
                airline_code: kind === "airline" ? airlineCode : null,
                unit_label:
                    unitLabel.trim() ||
                    (kind === "airline" ? "miles" : "points"),
                balance: parsedBalance,
                conversion_rules: cleanRules,
                never_expires: neverExpires,
                next_expiry_date: neverExpires
                    ? null
                    : nextExpiryDate.trim() || null,
                expiring_points: neverExpires ? null : parsedExpiring,
                notes: notes.trim() || null,
            };

            if (poolToEdit) {
                await updatePoolMutation.mutateAsync({
                    id: poolToEdit.id,
                    updates: payload,
                });
            } else {
                await addPoolMutation.mutateAsync(payload);
            }
            onClose();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not save pool.",
            );
        }
    };

    const isSubmitting =
        addPoolMutation.isPending || updatePoolMutation.isPending;

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-lg">
            <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    title={poolToEdit ? "Edit Pool" : "Add Pool"}
                    icon={<Coins className="h-5 w-5" />}
                    iconBgColor="bg-(--pastel-butter-light)"
                    onClose={onClose}
                />
                <ModalBody className="space-y-4">
                    {(error ?? fieldErrors.formError) && (
                        <Alert variant="danger" title="Check Details">
                            {error ?? fieldErrors.formError}
                        </Alert>
                    )}

                    <AnimatePresence mode="wait" initial={false}>
                        <m.div key={step} {...getFadeRise()}>
                            {step === "pick" ? (
                                <MilesPresetPicker
                                    kind={initialKind}
                                    onSelect={handlePresetSelect}
                                />
                            ) : (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <Input
                                            label="Name"
                                            value={name}
                                            onChange={(e) => {
                                                setName(e.target.value);
                                                clearErrors("name");
                                            }}
                                            error={errors.name}
                                            placeholder="e.g. Citi Miles"
                                            required
                                        />
                                        <Select
                                            label="Owner"
                                            value={ownerId}
                                            onValueChange={(v) => {
                                                setOwnerId(v);
                                                clearErrors("ownerId");
                                            }}
                                            error={errors.ownerId}
                                            options={memberOptions}
                                        />
                                    </div>

                                    <Input
                                        label="Balance"
                                        type="number"
                                        min="0"
                                        step="1"
                                        mono
                                        value={balance}
                                        onChange={(e) => {
                                            setBalance(e.target.value);
                                            clearErrors("balance");
                                        }}
                                        error={errors.balance}
                                        placeholder="0"
                                    />

                                    <div className="rounded-xl border-2 border-(--border-subtle) bg-(--bg-cream) p-3 space-y-3">
                                        <Switch
                                            checked={neverExpires}
                                            onChange={setNeverExpires}
                                            label="Never Expires"
                                            hint="Tag non-expiring points like Citi Miles or OCBC 90°N"
                                        />

                                        {!neverExpires && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                                <Input
                                                    label="Next Expiry Date"
                                                    type="date"
                                                    value={nextExpiryDate}
                                                    onChange={(e) =>
                                                        setNextExpiryDate(
                                                            e.target.value,
                                                        )
                                                    }
                                                />
                                                <Input
                                                    label="Expiring Amount"
                                                    type="number"
                                                    min="0"
                                                    step="1"
                                                    mono
                                                    value={expiringPoints}
                                                    onChange={(e) => {
                                                        setExpiringPoints(
                                                            e.target.value,
                                                        );
                                                        clearErrors(
                                                            "expiringPoints",
                                                        );
                                                    }}
                                                    error={
                                                        errors.expiringPoints
                                                    }
                                                    placeholder="Optional"
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <CollapsibleSection
                                        title="Advanced"
                                        defaultOpen={
                                            !poolToEdit &&
                                            presetKey === CUSTOM_PRESET_VALUE
                                        }
                                    >
                                        <div className="space-y-4">
                                            <div className="space-y-1.5">
                                                <span
                                                    className={
                                                        FIELD_LABEL_CLASS
                                                    }
                                                >
                                                    Pool Type
                                                </span>
                                                <SegmentedTabs
                                                    ariaLabel="Pool type"
                                                    tabs={[
                                                        {
                                                            id: "bank_points",
                                                            label: "Bank / Points",
                                                        },
                                                        {
                                                            id: "airline",
                                                            label: "Airline Program",
                                                        },
                                                    ]}
                                                    activeTab={kind}
                                                    onChange={(tab) =>
                                                        setKind(
                                                            tab as MilesPoolKind,
                                                        )
                                                    }
                                                />
                                            </div>

                                            {kind === "airline" && (
                                                <Select
                                                    label="Airline"
                                                    value={airlineCode}
                                                    onValueChange={(code) => {
                                                        setAirlineCode(code);
                                                        if (
                                                            !poolToEdit &&
                                                            !name.trim()
                                                        ) {
                                                            setName(
                                                                getAirlineLabel(
                                                                    code,
                                                                ),
                                                            );
                                                        }
                                                    }}
                                                    options={airlineOptions}
                                                />
                                            )}

                                            {kind === "airline" && (
                                                <Select
                                                    label="Airline"
                                                    value={airlineCode}
                                                    onValueChange={(code) => {
                                                        setAirlineCode(code);
                                                        if (
                                                            !poolToEdit &&
                                                            !name.trim()
                                                        ) {
                                                            setName(
                                                                getAirlineLabel(
                                                                    code,
                                                                ),
                                                            );
                                                        }
                                                    }}
                                                    options={airlineOptions}
                                                />
                                            )}

                                            <Input
                                                label="Unit Label"
                                                value={unitLabel}
                                                onChange={(e) =>
                                                    setUnitLabel(e.target.value)
                                                }
                                                placeholder="points"
                                            />

                                            {kind === "bank_points" && (
                                                <div className="space-y-2">
                                                    <span
                                                        className={
                                                            FIELD_LABEL_CLASS
                                                        }
                                                    >
                                                        Conversion Rules (
                                                        {conversionRules.length}
                                                        )
                                                    </span>
                                                    <div className="space-y-3">
                                                        {conversionRules.map(
                                                            (rule, idx) => (
                                                                <div
                                                                    key={`${rule.airline_code}-${idx}`}
                                                                    className="rounded-xl border border-(--border-subtle) bg-(--bg-cream) p-3 space-y-2.5"
                                                                >
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <div className="min-w-0 flex-1">
                                                                            <Select
                                                                                label="Airline"
                                                                                sizeVariant="sm"
                                                                                value={
                                                                                    rule.airline_code
                                                                                }
                                                                                onValueChange={(
                                                                                    val,
                                                                                ) =>
                                                                                    handleRuleChange(
                                                                                        idx,
                                                                                        "airline_code",
                                                                                        val,
                                                                                    )
                                                                                }
                                                                                options={
                                                                                    airlineOptions
                                                                                }
                                                                            />
                                                                        </div>
                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="icon-sm"
                                                                            aria-label="Remove conversion rule"
                                                                            onClick={() =>
                                                                                handleRemoveRule(
                                                                                    idx,
                                                                                )
                                                                            }
                                                                            className="mt-5 shrink-0"
                                                                        >
                                                                            <Trash2 className="h-4 w-4 text-rose-600" />
                                                                        </Button>
                                                                    </div>

                                                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                                        <Input
                                                                            label="Pts / Mile"
                                                                            type="number"
                                                                            step="any"
                                                                            min="0.01"
                                                                            sizeVariant="sm"
                                                                            mono
                                                                            value={String(
                                                                                rule.points_per_mile,
                                                                            )}
                                                                            onChange={(
                                                                                e,
                                                                            ) =>
                                                                                handleRuleChange(
                                                                                    idx,
                                                                                    "points_per_mile",
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                                )
                                                                            }
                                                                        />
                                                                        <Input
                                                                            label="Min Block"
                                                                            type="number"
                                                                            step="1"
                                                                            min="1"
                                                                            sizeVariant="sm"
                                                                            mono
                                                                            value={String(
                                                                                rule.min_block_points,
                                                                            )}
                                                                            onChange={(
                                                                                e,
                                                                            ) =>
                                                                                handleRuleChange(
                                                                                    idx,
                                                                                    "min_block_points",
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                                )
                                                                            }
                                                                        />
                                                                        <Input
                                                                            label="Step"
                                                                            type="number"
                                                                            step="1"
                                                                            min="1"
                                                                            sizeVariant="sm"
                                                                            mono
                                                                            value={String(
                                                                                rule.step_points,
                                                                            )}
                                                                            onChange={(
                                                                                e,
                                                                            ) =>
                                                                                handleRuleChange(
                                                                                    idx,
                                                                                    "step_points",
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                                )
                                                                            }
                                                                        />
                                                                        <Input
                                                                            label="Fee (S$)"
                                                                            type="number"
                                                                            step="any"
                                                                            min="0"
                                                                            sizeVariant="sm"
                                                                            mono
                                                                            value={String(
                                                                                rule.fee_sgd,
                                                                            )}
                                                                            onChange={(
                                                                                e,
                                                                            ) =>
                                                                                handleRuleChange(
                                                                                    idx,
                                                                                    "fee_sgd",
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                                )
                                                                            }
                                                                        />
                                                                    </div>
                                                                </div>
                                                            ),
                                                        )}

                                                        <Button
                                                            type="button"
                                                            variant="secondary"
                                                            size="sm"
                                                            leftIcon={
                                                                <Plus className="h-3.5 w-3.5" />
                                                            }
                                                            onClick={
                                                                handleAddRule
                                                            }
                                                        >
                                                            Add Rule
                                                        </Button>
                                                    </div>
                                                </div>
                                            )}

                                            <Textarea
                                                label="Notes"
                                                value={notes}
                                                onChange={(e) =>
                                                    setNotes(e.target.value)
                                                }
                                                rows={2}
                                                placeholder="Optional transfer notes or tier details"
                                            />
                                        </div>
                                    </CollapsibleSection>
                                </div>
                            )}
                        </m.div>
                    </AnimatePresence>
                </ModalBody>
                <ModalFooter>
                    {step === "form" && !poolToEdit && (
                        <Button
                            type="button"
                            variant="ghost"
                            leftIcon={<ChevronLeft className="h-4 w-4" />}
                            onClick={() => {
                                setError(null);
                                setStep("pick");
                            }}
                            disabled={isSubmitting}
                        >
                            Back
                        </Button>
                    )}
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        Cancel
                    </Button>
                    {step === "form" && (
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={isSubmitting}
                        >
                            {poolToEdit ? "Save Pool" : "Add Pool"}
                        </Button>
                    )}
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}
