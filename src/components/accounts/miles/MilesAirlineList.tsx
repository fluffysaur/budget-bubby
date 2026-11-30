import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import type { HouseholdMember } from "../../../types/finance";
import {
    formatMilesCount,
    type AirlineOverviewRow,
} from "../../../lib/milesMath";
import { getAirlineLabel } from "../../../lib/milesPresets";
import {
    Badge,
    Button,
    StackedBar,
    type StackedBarSegment,
    type StackedBarTone,
    TruncatedText,
} from "../../ui";

const OWNER_TONES: StackedBarTone[] = [
    "lilac",
    "mint",
    "butter",
    "coral",
    "pink",
];
const VISIBLE_COUNT = 4;

export interface MilesAirlineListProps {
    rows: AirlineOverviewRow[];
    members: HouseholdMember[];
    /** Segment each bar by owner (household view with several members). */
    splitByOwner: boolean;
    tablesAvailable: boolean;
    onSelect: (airlineCode: string) => void;
    onAddPool: () => void;
}

export function MilesAirlineList({
    rows,
    members,
    splitByOwner,
    tablesAvailable,
    onSelect,
    onAddPool,
}: MilesAirlineListProps) {
    const [showAll, setShowAll] = useState(false);

    const ownerMeta = useMemo(() => {
        const map = new Map<string, { name: string; tone: StackedBarTone }>();
        members.forEach((member, idx) => {
            map.set(member.id, {
                name: member.display_name,
                tone: OWNER_TONES[idx % OWNER_TONES.length],
            });
        });
        return map;
    }, [members]);

    const maxMiles = rows.reduce((max, r) => Math.max(max, r.totalMiles), 0);
    const visibleRows = showAll ? rows : rows.slice(0, VISIBLE_COUNT);
    const hiddenCount = rows.length - VISIBLE_COUNT;

    return (
        <section className="space-y-3" data-testid="miles-airline-list">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold font-display text-(--text-ink)">
                    Your Airlines
                </h2>
                <div className="flex items-center gap-2 shrink-0">
                    <Button
                        variant="primary"
                        size="icon-sm"
                        aria-label="Add pool"
                        onClick={onAddPool}
                        disabled={!tablesAvailable}
                    >
                        <Plus className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div className="space-y-2">
                {visibleRows.map((row) => {
                    const label = getAirlineLabel(row.airlineCode);
                    const segments: StackedBarSegment[] = splitByOwner
                        ? row.byOwner.map((share) => {
                              const meta = ownerMeta.get(share.ownerId);
                              const name = meta?.name ?? "Member";
                              return {
                                  id: share.ownerId,
                                  label: name,
                                  value: share.miles,
                                  tone: meta?.tone ?? "lilac",
                                  tooltip: `${name}: ${formatMilesCount(share.miles)}`,
                              };
                          })
                        : [
                              {
                                  id: row.airlineCode,
                                  label,
                                  value: row.totalMiles,
                                  tone: "lilac",
                              },
                          ];
                    return (
                        <button
                            key={row.airlineCode}
                            type="button"
                            onClick={() => onSelect(row.airlineCode)}
                            aria-label={`${label}, ${formatMilesCount(row.totalMiles)} miles`}
                            data-testid={`miles-airline-row-${row.airlineCode}`}
                            className="w-full min-h-11 rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) px-3 py-2.5 text-left shadow-cute-sm space-y-1.5 cursor-pointer hover:bg-(--bg-cream) active:translate-x-0.5 active:translate-y-0.5 transition-press"
                        >
                            <div className="flex items-center gap-2">
                                <div className="min-w-0 flex-1">
                                    <TruncatedText
                                        text={label}
                                        className="font-bold text-sm text-(--text-ink) font-display"
                                    />
                                </div>
                                <span className="shrink-0 font-black font-display text-base tabular-nums text-(--text-ink)">
                                    {formatMilesCount(row.totalMiles)}
                                </span>
                                <ChevronRight
                                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                                    aria-hidden="true"
                                />
                            </div>
                            <StackedBar
                                size="sm"
                                total={maxMiles}
                                segments={segments}
                                ariaLabel={`${label} miles by owner`}
                            />
                        </button>
                    );
                })}
            </div>

            {hiddenCount > 0 && (
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAll((v) => !v)}
                    aria-expanded={showAll}
                    className="w-full"
                >
                    {showAll ? "Show less" : "Show all"}
                    {!showAll && (
                        <Badge variant="slate" size="sm" className="ml-1.5">
                            {hiddenCount}
                        </Badge>
                    )}
                </Button>
            )}
        </section>
    );
}
