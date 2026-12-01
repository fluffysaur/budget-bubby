import { useMemo, useState } from "react";
import { Hourglass, Plus } from "lucide-react";
import type {
    HouseholdMember,
    MilesPool,
    MilesPoolKind,
} from "../../../types/finance";
import {
    formatMilesCount,
    getBalanceFreshness,
    getExpiryStatus,
    getPoolPrimaryConversion,
} from "../../../lib/milesMath";
import { formatShortDate } from "../../../lib/milesFormat";
import { sortPoolsStalestFirst } from "../../../lib/milesBalanceUpdate";
import { getAirlineLabel } from "../../../lib/milesPresets";
import { getPresetInitials } from "../../../lib/milesPresetSearch";
import { Badge, Button, Card, MetaList, TruncatedText } from "../../ui";
import { MilesPoolActionsMenu } from "./MilesPoolActionsMenu";
import { MilesPoolLogo } from "./MilesPoolLogo";

const VISIBLE_COUNT = 6;

export interface MilesPoolListProps {
    kind: MilesPoolKind;
    title: string;
    pools: MilesPool[];
    members: HouseholdMember[];
    showOwnerBadge: boolean;
    addDisabled?: boolean;
    onAdd: (kind: MilesPoolKind) => void;
    onSelect: (pool: MilesPool) => void;
    onTransfer: (pool: MilesPool) => void;
    onEdit: (pool: MilesPool) => void;
    onDelete: (pool: MilesPool) => void;
}

const EMPTY_COPY: Record<MilesPoolKind, { label: string; prompt: string }> = {
    airline: { label: "Add airline", prompt: "Track miles you already hold" },
    bank_points: {
        label: "Add points",
        prompt: "Track card points that transfer",
    },
};

function hasExpiryChip(pool: MilesPool): boolean {
    const { status } = getExpiryStatus(pool);
    return status === "expired" || status === "expiring_soon";
}

/** Expiry chip; staleness is a dot on the logo instead. */
function PoolChip({ pool }: { pool: MilesPool }) {
    const expiry = getExpiryStatus(pool);
    if (expiry.status === "expired") {
        return (
            <Badge
                variant="over"
                size="sm"
                icon={<Hourglass className="h-3 w-3" />}
                className="shrink-0"
            >
                Expired
            </Badge>
        );
    }
    if (expiry.status === "expiring_soon" && pool.next_expiry_date) {
        return (
            <Badge
                variant="near"
                size="sm"
                icon={<Hourglass className="h-3 w-3" />}
                className="shrink-0"
            >
                {formatShortDate(pool.next_expiry_date)}
            </Badge>
        );
    }
    return null;
}

/** What a points pool is worth in its best airline, if it has rules. */
function getConversionText(pool: MilesPool): string | null {
    if (pool.kind !== "bank_points") return null;
    const primary = getPoolPrimaryConversion(pool);
    if (primary && primary.result.convertibleMiles > 0) {
        return `≈ ${formatMilesCount(primary.result.convertibleMiles)} ${getAirlineLabel(primary.airlineCode)}`;
    }
    return pool.conversion_rules.length > 0 ? "Below 1 block" : null;
}

function getTileLabel(pool: MilesPool): string {
    if (pool.kind === "airline" && pool.airline_code) {
        return pool.airline_code.slice(0, 3).toUpperCase();
    }
    return getPresetInitials(pool.name);
}

export function MilesPoolList({
    kind,
    title,
    pools,
    members,
    showOwnerBadge,
    addDisabled = false,
    onAdd,
    onSelect,
    onTransfer,
    onEdit,
    onDelete,
}: MilesPoolListProps) {
    const [showAll, setShowAll] = useState(false);

    const sorted = useMemo(() => sortPoolsStalestFirst(pools), [pools]);
    const ownerNameById = useMemo(
        () => new Map(members.map((m) => [m.id, m.display_name])),
        [members],
    );

    const visible = showAll ? sorted : sorted.slice(0, VISIBLE_COUNT);
    const empty = EMPTY_COPY[kind];

    return (
        <section className="space-y-3" data-testid={`miles-pool-list-${kind}`}>
            <h2 className="text-base font-bold font-display text-(--text-ink)">
                {title}
            </h2>
            <Card variant="white" elevation="sm" padding="none">
                {sorted.length === 0 ? (
                    <button
                        type="button"
                        onClick={() => onAdd(kind)}
                        disabled={addDisabled}
                        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[inherit] px-3 py-2.5 text-left transition-colors hover:bg-(--bg-cream) disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <span
                            aria-hidden="true"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-(--text-muted) text-(--text-ink)"
                        >
                            <Plus className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-(--text-ink)">
                                {empty.label}
                            </span>
                            <span className="block text-xs text-(--text-muted)">
                                {empty.prompt}
                            </span>
                        </span>
                    </button>
                ) : (
                    <ul className="divide-y-2 divide-(--border-subtle)">
                        {visible.map((pool) => {
                            const ownerName = showOwnerBadge
                                ? ownerNameById.get(pool.owner_id)
                                : undefined;
                            const conversion = getConversionText(pool);
                            const freshness = getBalanceFreshness([pool]);
                            const staleDays = freshness?.isStale
                                ? freshness.daysAgo
                                : null;
                            const unit =
                                pool.unit_label.trim().toLowerCase() ===
                                pool.name.trim().toLowerCase()
                                    ? null
                                    : pool.unit_label;
                            return (
                                <li
                                    key={pool.id}
                                    data-testid={`miles-pool-row-${pool.id}`}
                                    className="flex items-center"
                                >
                                    <button
                                        type="button"
                                        onClick={() => onSelect(pool)}
                                        aria-label={`Update ${pool.name}${ownerName ? `, ${ownerName}` : ""}${staleDays !== null ? `, updated ${staleDays} days ago` : ""}`}
                                        className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-2.5 pl-3 text-left transition-colors hover:bg-(--bg-cream)"
                                    >
                                        <span className="relative shrink-0">
                                            <MilesPoolLogo
                                                name={pool.name}
                                                kind={pool.kind}
                                                airlineCode={pool.airline_code}
                                                presetKey={pool.preset_key}
                                                initials={getTileLabel(pool)}
                                            />
                                            {staleDays !== null && (
                                                <span
                                                    aria-hidden="true"
                                                    data-testid="miles-pool-stale-dot"
                                                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-(--border-ink) bg-amber-500"
                                                />
                                            )}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <TruncatedText
                                                text={pool.name}
                                                className="text-sm font-bold text-(--text-ink)"
                                            />
                                            {/* One line: a fact that does not fit
                                                wraps out of view, so the owner
                                                goes before the conversion. */}
                                            {(ownerName || conversion) && (
                                                <MetaList
                                                    items={[
                                                        conversion && (
                                                            <span className="block truncate">
                                                                {conversion}
                                                            </span>
                                                        ),
                                                        ownerName,
                                                    ]}
                                                    className="h-3.75 text-xs text-(--text-muted)"
                                                />
                                            )}
                                        </span>
                                        <span className="flex shrink-0 flex-col items-end text-right">
                                            <span className="font-display text-[15px] leading-tight font-black tabular-nums text-(--text-ink)">
                                                {formatMilesCount(pool.balance)}
                                            </span>
                                            {hasExpiryChip(pool) ? (
                                                <PoolChip pool={pool} />
                                            ) : (
                                                unit && (
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-(--text-muted)">
                                                        {unit}
                                                    </span>
                                                )
                                            )}
                                        </span>
                                    </button>
                                    <MilesPoolActionsMenu
                                        pool={pool}
                                        onTransfer={onTransfer}
                                        onEdit={onEdit}
                                        onDelete={onDelete}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Card>
            {sorted.length > VISIBLE_COUNT && (
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAll((v) => !v)}
                    aria-expanded={showAll}
                    className="w-full"
                >
                    {showAll ? "Show less" : `Show all (${sorted.length})`}
                </Button>
            )}
        </section>
    );
}
