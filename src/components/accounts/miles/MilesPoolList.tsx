import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import type {
    HouseholdMember,
    MilesPool,
    MilesPoolKind,
} from "../../../types/finance";
import {
    formatMilesCount,
    getBalanceFreshness,
    getExpiryStatus,
} from "../../../lib/milesMath";
import { sortPoolsStalestFirst } from "../../../lib/milesBalanceUpdate";
import { Button, Card, MetaList, TruncatedText } from "../../ui";
import { MilesExpiryBadge } from "./MilesExpiryBadge";
import { MilesPoolLogo } from "./MilesPoolLogo";
import { getConversionText, getTileLabel, getUnitText } from "./poolDisplay";

const VISIBLE_COUNT = 6;

export interface MilesPoolListProps {
    kind: MilesPoolKind;
    title: string;
    pools: MilesPool[];
    members: HouseholdMember[];
    showOwnerBadge: boolean;
    addDisabled?: boolean;
    onAdd: (kind: MilesPoolKind) => void;
    /** Opens the pool's sheet. */
    onSelect: (pool: MilesPool) => void;
}

const EMPTY_COPY: Record<MilesPoolKind, { label: string; prompt: string }> = {
    airline: { label: "Add airline", prompt: "Track miles you already hold" },
    bank_points: {
        label: "Add points",
        prompt: "Track card points that transfer",
    },
};

export function MilesPoolList({
    kind,
    title,
    pools,
    members,
    showOwnerBadge,
    addDisabled = false,
    onAdd,
    onSelect,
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
            <Card padding="none" className="px-3.5">
                {sorted.length === 0 ? (
                    <button
                        type="button"
                        onClick={() => onAdd(kind)}
                        disabled={addDisabled}
                        className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-press active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <span
                            aria-hidden="true"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-dashed border-(--text-muted) text-(--text-ink)"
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
                    <ul className="divide-y divide-(--border-subtle)">
                        {visible.map((pool) => {
                            const ownerName = showOwnerBadge
                                ? ownerNameById.get(pool.owner_id)
                                : undefined;
                            const conversion = getConversionText(pool);
                            const freshness = getBalanceFreshness([pool]);
                            const staleDays = freshness?.isStale
                                ? freshness.daysAgo
                                : null;
                            const expiry = getExpiryStatus(pool).status;
                            const hasExpiry =
                                expiry === "expired" ||
                                expiry === "expiring_soon";
                            const unit = getUnitText(pool);
                            const label = [
                                pool.name,
                                ownerName,
                                `${formatMilesCount(pool.balance)} ${pool.unit_label}`,
                                expiry === "expired" && "expired",
                                expiry === "expiring_soon" && "expiring soon",
                                staleDays !== null &&
                                    `updated ${staleDays} days ago`,
                            ]
                                .filter(Boolean)
                                .join(", ");
                            return (
                                <li
                                    key={pool.id}
                                    data-testid={`miles-pool-row-${pool.id}`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => onSelect(pool)}
                                        aria-label={label}
                                        className="flex min-h-16 w-full cursor-pointer items-center gap-2.5 py-2.5 text-left transition-press active:scale-[0.99]"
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
                                                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-(--bg-card) bg-(--tone-near)"
                                                />
                                            )}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <TruncatedText
                                                text={pool.name}
                                                clickThrough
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
                                            {hasExpiry ? (
                                                <MilesExpiryBadge pool={pool} />
                                            ) : (
                                                unit && (
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-(--text-muted)">
                                                        {unit}
                                                    </span>
                                                )
                                            )}
                                        </span>
                                        <ChevronRight
                                            aria-hidden="true"
                                            className="h-4 w-4 shrink-0 text-(--text-muted)"
                                        />
                                    </button>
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
