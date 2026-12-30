/**
 * MilesPoolSheet: one pool's balance, expiry and transfer value, with the
 * buttons to update, transfer, edit or delete it.
 */

import { useState } from "react";
import { ArrowRightLeft, Pencil, Trash2 } from "lucide-react";
import type { HouseholdMember, MilesPool } from "../../../types/finance";
import {
    formatMilesCount,
    getBalanceFreshness,
} from "../../../lib/milesMath";
import { formatAgeShort, formatShortDate } from "../../../lib/milesFormat";
import { Button, DetailRows, DetailSheet } from "../../ui";
import { MilesExpiryBadge } from "./MilesExpiryBadge";
import { MilesPoolLogo } from "./MilesPoolLogo";
import { getConversionText, getTileLabel } from "./poolDisplay";

export interface MilesPoolSheetProps {
    /** Null closes the sheet. */
    pool: MilesPool | null;
    members: HouseholdMember[];
    showOwnerBadge: boolean;
    onClose: () => void;
    onUpdate: (pool: MilesPool) => void;
    onTransfer: (pool: MilesPool) => void;
    onEdit: (pool: MilesPool) => void;
    onDelete: (pool: MilesPool) => void;
}

export function MilesPoolSheet({
    pool,
    members,
    showOwnerBadge,
    onClose,
    onUpdate,
    onTransfer,
    onEdit,
    onDelete,
}: MilesPoolSheetProps) {
    // Keep the last pool while closing, so the sheet doesn't empty out
    const [shown, setShown] = useState(pool);
    if (pool && pool !== shown) setShown(pool);
    if (!shown) return null;

    const freshness = getBalanceFreshness([shown]);
    const conversion = getConversionText(shown);
    const owner = showOwnerBadge
        ? members.find((m) => m.id === shown.owner_id)?.display_name
        : undefined;
    const canTransfer =
        shown.kind === "bank_points" && shown.conversion_rules.length > 0;

    const rows = [
        ...(owner ? [{ label: "Owner", value: owner }] : []),
        ...(conversion ? [{ label: "Converts", value: conversion }] : []),
        {
            label: "Expires",
            value: shown.never_expires
                ? "Never"
                : shown.next_expiry_date
                  ? formatShortDate(shown.next_expiry_date)
                  : "Not set",
        },
        ...(!shown.never_expires && shown.expiring_points
            ? [
                  {
                      label: "Expiring",
                      value: formatMilesCount(shown.expiring_points),
                  },
              ]
            : []),
        ...(freshness
            ? [{ label: "Updated", value: formatAgeShort(freshness.daysAgo) }]
            : []),
    ];

    return (
        <DetailSheet
            isOpen={pool !== null}
            onClose={onClose}
            title={shown.name}
            icon={
                <MilesPoolLogo
                    name={shown.name}
                    kind={shown.kind}
                    airlineCode={shown.airline_code}
                    presetKey={shown.preset_key}
                    initials={getTileLabel(shown)}
                />
            }
            data-testid="miles-pool-sheet"
            footer={
                <>
                    <Button
                        variant="ghost"
                        size="icon-md"
                        aria-label={`Delete ${shown.name}`}
                        className="mr-auto min-h-11 min-w-11 shrink-0"
                        onClick={() => onDelete(shown)}
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="secondary"
                        aria-label={`Edit ${shown.name}`}
                        className="min-h-11"
                        leftIcon={<Pencil className="h-4 w-4" />}
                        onClick={() => onEdit(shown)}
                    >
                        Edit
                    </Button>
                    <Button
                        variant="primary"
                        className="min-h-11"
                        onClick={() => onUpdate(shown)}
                    >
                        Update Balance
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <div>
                    <div className="text-4xl font-black font-display tracking-tight text-(--text-ink) tabular-nums">
                        {formatMilesCount(shown.balance)}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-(--text-muted)">
                            {shown.unit_label}
                        </span>
                        <MilesExpiryBadge pool={shown} />
                    </div>
                </div>
                <DetailRows rows={rows} />
                {shown.notes && (
                    <p className="wrap-break-word text-sm text-(--text-muted)">
                        {shown.notes}
                    </p>
                )}
                {canTransfer && (
                    <Button
                        variant="secondary"
                        className="min-h-11 w-full"
                        leftIcon={<ArrowRightLeft className="h-4 w-4" />}
                        onClick={() => onTransfer(shown)}
                    >
                        Transfer
                    </Button>
                )}
            </div>
        </DetailSheet>
    );
}
