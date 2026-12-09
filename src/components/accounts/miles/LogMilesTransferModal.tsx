import React, { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Minus, Plus } from "lucide-react";
import type { HouseholdMember, MilesPool } from "../../../types/finance";
import {
    calculateMilesFromPoints,
    formatMilesCount,
    getLocalTodayIso,
    getValidTransferOptions,
    isValidTransferBlock,
} from "../../../lib/milesMath";
import { getAirlineLabel } from "../../../lib/milesPresets";
import { useLogMilesTransferMutation } from "../../../hooks/finance/miles";
import {
    Alert,
    AnimatedModal,
    Button,
    Input,
    MetaFigure,
    MetaList,
    ModalBody,
    ModalFooter,
    ModalHeader,
    Select,
    Textarea,
} from "../../ui";
import { milesTransferSchema } from "../../../lib/schemas/miles";
import { useFieldErrors } from "../../../hooks/useFieldErrors";

export interface LogMilesTransferModalProps {
    isOpen: boolean;
    onClose: () => void;
    sourcePool: MilesPool | null;
    allPools: MilesPool[];
    members: HouseholdMember[];
    initialTargetAirline?: string | null;
}

const NO_TARGET_POOL_VALUE = "__none__";
const INLINE_FIELDS = ["fee"] as const;

export function LogMilesTransferModal({
    isOpen,
    onClose,
    sourcePool,
    allPools,
    members,
    initialTargetAirline = null,
}: LogMilesTransferModalProps) {
    const logTransferMutation = useLogMilesTransferMutation();

    const availableAirlines = useMemo(
        () =>
            sourcePool
                ? sourcePool.conversion_rules.map((r) => r.airline_code)
                : [],
        [sourcePool],
    );

    const [targetAirline, setTargetAirline] = useState<string>("");
    const [pointsSpent, setPointsSpent] = useState<string>("0");
    const [feeSgd, setFeeSgd] = useState<string>("0");
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;
    const [targetPoolId, setTargetPoolId] =
        useState<string>(NO_TARGET_POOL_VALUE);
    const [createTargetPool, setCreateTargetPool] = useState<boolean>(false);
    const [transferredAt, setTransferredAt] =
        useState<string>(getLocalTodayIso());
    const [notes, setNotes] = useState<string>("");
    const [error, setError] = useState<string | null>(null);

    const activeRule = useMemo(
        () =>
            sourcePool?.conversion_rules.find(
                (r) => r.airline_code === targetAirline,
            ) ?? null,
        [sourcePool, targetAirline],
    );

    const transferOptions = useMemo(
        () =>
            sourcePool && targetAirline
                ? getValidTransferOptions(sourcePool, targetAirline)
                : null,
        [sourcePool, targetAirline],
    );

    const matchingAirlinePools = useMemo(() => {
        if (!sourcePool || !targetAirline) return [];
        return allPools.filter(
            (p) =>
                p.kind === "airline" &&
                p.airline_code === targetAirline &&
                p.owner_id === sourcePool.owner_id,
        );
    }, [allPools, sourcePool, targetAirline]);

    const ownerName = useMemo(
        () =>
            members.find((m) => m.id === sourcePool?.owner_id)?.display_name ??
            "Owner",
        [members, sourcePool],
    );

    useEffect(() => {
        if (!isOpen || !sourcePool) return;
        setError(null);
        resetErrors();
        const defaultAirline =
            initialTargetAirline &&
            availableAirlines.includes(initialTargetAirline)
                ? initialTargetAirline
                : (availableAirlines[0] ?? "");
        setTargetAirline(defaultAirline);
        setTransferredAt(getLocalTodayIso());
        setNotes("");
    }, [
        isOpen,
        sourcePool,
        initialTargetAirline,
        availableAirlines,
        resetErrors,
    ]);

    useEffect(() => {
        if (!isOpen || !sourcePool || !targetAirline) return;
        const opts = getValidTransferOptions(sourcePool, targetAirline);
        const rule = sourcePool.conversion_rules.find(
            (r) => r.airline_code === targetAirline,
        );
        setPointsSpent(opts ? String(opts.minPoints) : "0");
        setFeeSgd(rule ? String(rule.fee_sgd) : "0");

        const ownerPool = allPools.find(
            (p) =>
                p.kind === "airline" &&
                p.airline_code === targetAirline &&
                p.owner_id === sourcePool.owner_id,
        );
        if (ownerPool) {
            setTargetPoolId(ownerPool.id);
            setCreateTargetPool(false);
        } else {
            setTargetPoolId(NO_TARGET_POOL_VALUE);
            setCreateTargetPool(true);
        }
    }, [isOpen, sourcePool, targetAirline, allPools]);

    const parsedPoints = Number(pointsSpent || 0);
    const milesReceived = activeRule
        ? calculateMilesFromPoints(parsedPoints, activeRule.points_per_mile)
        : 0;
    const remainingSourcePoints = sourcePool
        ? Math.max(0, sourcePool.balance - parsedPoints)
        : 0;

    const handleStep = (direction: -1 | 1) => {
        if (!transferOptions) return;
        const { minPoints, maxPoints, stepPoints } = transferOptions;
        const next = Math.min(
            maxPoints,
            Math.max(minPoints, parsedPoints + direction * stepPoints),
        );
        setPointsSpent(String(next));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!sourcePool || !activeRule) {
            setError("Select a valid target airline.");
            return;
        }
        if (
            !isValidTransferBlock(parsedPoints, activeRule, sourcePool.balance)
        ) {
            setError(
                `Enter a valid block (min ${formatMilesCount(activeRule.min_block_points)}, step ${formatMilesCount(activeRule.step_points)} ${sourcePool.unit_label}).`,
            );
            return;
        }
        const parsed = milesTransferSchema.safeParse({
            milesReceived,
            fee: feeSgd,
        });
        if (!parsed.success) {
            fieldErrors.report(
                parsed.error,
                e.currentTarget as HTMLFormElement,
            );
            return;
        }
        resetErrors();
        const parsedFee = parsed.data.fee;

        try {
            const hasOwnerAirlinePool = matchingAirlinePools.length > 0;
            await logTransferMutation.mutateAsync({
                source_pool_id: sourcePool.id,
                target_pool_id:
                    targetPoolId === NO_TARGET_POOL_VALUE ? null : targetPoolId,
                create_target_pool:
                    !hasOwnerAirlinePool &&
                    targetPoolId === NO_TARGET_POOL_VALUE &&
                    createTargetPool,
                target_airline: targetAirline,
                points_spent: parsedPoints,
                miles_received: milesReceived,
                fee_sgd: parsedFee,
                transferred_at: transferredAt || getLocalTodayIso(),
                notes: notes.trim() || null,
            });
            onClose();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Could not log transfer.",
            );
        }
    };

    return (
        <AnimatedModal isOpen={isOpen} onClose={onClose} maxWidth="max-w-md">
            <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    title="Log Transfer"
                    subtitle={
                        sourcePool
                            ? `${sourcePool.name} (${formatMilesCount(sourcePool.balance)} ${sourcePool.unit_label})`
                            : undefined
                    }
                    icon={<ArrowRightLeft className="h-5 w-5" />}
                    iconBgColor="bg-(--pastel-lilac-light)"
                    onClose={onClose}
                />
                <ModalBody className="space-y-4">
                    {(error ?? fieldErrors.formError) && (
                        <Alert variant="danger" title="Cannot Transfer">
                            {error ?? fieldErrors.formError}
                        </Alert>
                    )}

                    <Select
                        label="Target Airline"
                        value={targetAirline}
                        onValueChange={setTargetAirline}
                        options={availableAirlines.map((code) => ({
                            value: code,
                            label: getAirlineLabel(code),
                        }))}
                    />

                    {!transferOptions && activeRule && sourcePool && (
                        <Alert variant="warning" title="Below Minimum Block">
                            Need{" "}
                            {formatMilesCount(
                                Math.max(
                                    0,
                                    activeRule.min_block_points -
                                        sourcePool.balance,
                                ),
                            )}{" "}
                            more {sourcePool.unit_label} to transfer to{" "}
                            {getAirlineLabel(targetAirline)}.
                        </Alert>
                    )}

                    {transferOptions && sourcePool && (
                        <div className="space-y-2">
                            <div className="flex items-end gap-2">
                                <div className="min-w-0 flex-1">
                                    <Input
                                        label={`Points to Convert (${sourcePool.unit_label})`}
                                        type="number"
                                        min={transferOptions.minPoints}
                                        max={transferOptions.maxPoints}
                                        step={transferOptions.stepPoints}
                                        mono
                                        value={pointsSpent}
                                        onChange={(e) =>
                                            setPointsSpent(e.target.value)
                                        }
                                    />
                                </div>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="icon-md"
                                    aria-label="Decrease by one block"
                                    onClick={() => handleStep(-1)}
                                    disabled={
                                        parsedPoints <=
                                        transferOptions.minPoints
                                    }
                                >
                                    <Minus className="h-4 w-4" />
                                </Button>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="icon-md"
                                    aria-label="Increase by one block"
                                    onClick={() => handleStep(1)}
                                    disabled={
                                        parsedPoints >=
                                        transferOptions.maxPoints
                                    }
                                >
                                    <Plus className="h-4 w-4" />
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        setPointsSpent(
                                            String(transferOptions.maxPoints),
                                        )
                                    }
                                >
                                    Max
                                </Button>
                            </div>

                            <div className="rounded-xl border border-(--border-subtle) bg-(--bg-cream) px-3 py-2.5">
                                <MetaList
                                    className="text-xs text-(--text-muted)"
                                    items={[
                                        <span key="recv">
                                            Receiving{" "}
                                            <MetaFigure>
                                                {formatMilesCount(
                                                    milesReceived,
                                                )}{" "}
                                                {getAirlineLabel(targetAirline)}
                                            </MetaFigure>
                                        </span>,
                                        <span key="left">
                                            Left in pool{" "}
                                            <MetaFigure>
                                                {formatMilesCount(
                                                    remainingSourcePoints,
                                                )}
                                            </MetaFigure>
                                        </span>,
                                    ]}
                                />
                            </div>
                        </div>
                    )}

                    {matchingAirlinePools.length > 0 ? (
                        <Select
                            label="Credit Airline Pool"
                            value={targetPoolId}
                            onValueChange={setTargetPoolId}
                            options={[
                                ...matchingAirlinePools.map((p) => ({
                                    value: p.id,
                                    label: `${p.name} (${formatMilesCount(p.balance)} ${p.unit_label})`,
                                })),
                                {
                                    value: NO_TARGET_POOL_VALUE,
                                    label: "Do not credit a pool",
                                },
                            ]}
                        />
                    ) : (
                        <label className="flex items-start gap-2.5 rounded-xl border-2 border-(--border-subtle) bg-(--bg-cream) p-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={createTargetPool}
                                onChange={(e) =>
                                    setCreateTargetPool(e.target.checked)
                                }
                                className="mt-0.5 h-4 w-4 rounded accent-(--pastel-lilac)"
                            />
                            <span className="text-xs text-(--text-ink) leading-snug">
                                Create{" "}
                                <span className="font-bold">
                                    {getAirlineLabel(targetAirline)}
                                </span>{" "}
                                pool for{" "}
                                <span className="font-bold">{ownerName}</span>{" "}
                                and credit {formatMilesCount(milesReceived)}{" "}
                                miles
                            </span>
                        </label>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="Transfer Fee (S$)"
                            type="number"
                            min="0"
                            step="0.01"
                            mono
                            value={feeSgd}
                            onChange={(e) => {
                                setFeeSgd(e.target.value);
                                clearErrors("fee");
                            }}
                            error={errors.fee}
                        />
                        <Input
                            label="Transfer Date"
                            type="date"
                            value={transferredAt}
                            onChange={(e) => setTransferredAt(e.target.value)}
                        />
                    </div>

                    <Textarea
                        label="Notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={2}
                        placeholder="Optional reference or trip note"
                    />
                </ModalBody>
                <ModalFooter>
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        disabled={logTransferMutation.isPending}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        isLoading={logTransferMutation.isPending}
                        disabled={!transferOptions}
                    >
                        Confirm Transfer
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}
