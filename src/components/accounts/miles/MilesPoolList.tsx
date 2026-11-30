import { useMemo, useState } from "react";
import { Clock, Hourglass } from "lucide-react";
import type { HouseholdMember, MilesPool } from "../../../types/finance";
import {
    formatMilesCount,
    getBalanceFreshness,
    getExpiryStatus,
} from "../../../lib/milesMath";
import { formatAgeShort, formatShortDate } from "../../../lib/milesFormat";
import { sortPoolsStalestFirst } from "../../../lib/milesBalanceUpdate";
import { Badge, Button, Card, TruncatedText } from "../../ui";
import { MilesPoolActionsMenu } from "./MilesPoolActionsMenu";

const VISIBLE_COUNT = 6;

export interface MilesPoolListProps {
    pools: MilesPool[];
    members: HouseholdMember[];
    showOwnerBadge: boolean;
    onSelect: (pool: MilesPool) => void;
    onTransfer: (pool: MilesPool) => void;
    onEdit: (pool: MilesPool) => void;
    onDelete: (pool: MilesPool) => void;
}

function getTileLabel(pool: MilesPool): string {
    if (pool.kind === "airline" && pool.airline_code) {
        return pool.airline_code.slice(0, 3).toUpperCase();
    }
    const words = pool.name.split(/\s+/).filter(Boolean);
    const letters = words.slice(0, 2).map((w) => w.charAt(0));
    return (letters.join("") || "?").toUpperCase();
}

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
    const freshness = getBalanceFreshness([pool]);
    if (!freshness) return null;
    return (
        <Badge
            variant={freshness.isStale ? "near" : "slate"}
            size="sm"
            icon={<Clock className="h-3 w-3" />}
            className="shrink-0"
        >
            {formatAgeShort(freshness.daysAgo)}
        </Badge>
    );
}

export function MilesPoolList({
    pools,
    members,
    showOwnerBadge,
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

    return (
        <section className="space-y-3" data-testid="miles-pool-list">
            <h2 className="text-base font-bold font-display text-(--text-ink)">
                Pools
            </h2>
            <Card variant="white" elevation="sm" padding="none">
                <ul className="divide-y-2 divide-(--border-subtle)">
                    {visible.map((pool) => {
                        const ownerName = showOwnerBadge
                            ? ownerNameById.get(pool.owner_id)
                            : undefined;
                        const tone =
                            pool.kind === "airline"
                                ? "bg-(--pastel-lilac-light) text-purple-900 dark:bg-purple-950/40 dark:text-(--pastel-lilac)"
                                : "bg-(--pastel-butter-light) text-amber-900 dark:bg-amber-950/40 dark:text-amber-200";
                        return (
                            <li
                                key={pool.id}
                                data-testid={`miles-pool-row-${pool.id}`}
                                className="flex items-center gap-1 pr-1"
                            >
                                <button
                                    type="button"
                                    onClick={() => onSelect(pool)}
                                    aria-label={`Update ${pool.name}${ownerName ? `, ${ownerName}` : ""}`}
                                    className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-(--bg-cream)"
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) text-[11px] font-black ${tone}`}
                                    >
                                        {getTileLabel(pool)}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <TruncatedText
                                            text={pool.name}
                                            className="text-sm font-bold text-(--text-ink)"
                                        />
                                        {ownerName && (
                                            <span className="block text-xs text-(--text-muted)">
                                                {ownerName}
                                            </span>
                                        )}
                                    </span>
                                    <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                                        <span className="block font-display text-sm font-black tabular-nums text-(--text-ink)">
                                            {formatMilesCount(pool.balance)}
                                        </span>
                                        <span className="block text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                                            {pool.unit_label}
                                        </span>
                                        <PoolChip pool={pool} />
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
