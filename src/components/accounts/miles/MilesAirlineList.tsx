import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import type { HouseholdMember } from "../../../types/finance";
import {
    formatMilesCount,
    type AirlineOverviewRow,
} from "../../../lib/milesMath";
import { getAirlineLabel } from "../../../lib/milesPresets";
import {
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
export interface MilesAirlineListProps {
    rows: AirlineOverviewRow[];
    members: HouseholdMember[];
    /** Segment each bar by owner (household view with several members). */
    splitByOwner: boolean;
    onSelect: (airlineCode: string) => void;
}

export function MilesAirlineList({
    rows,
    members,
    splitByOwner,
    onSelect,
}: MilesAirlineListProps) {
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

    return (
        <div className="space-y-1" data-testid="miles-airline-list">
            <div className="divide-y divide-(--border-subtle)">
                {rows.map((row) => {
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
                            className="w-full min-h-14 py-3 text-left space-y-1.5 cursor-pointer transition-press active:scale-[0.99]"
                        >
                            <div className="flex items-center gap-2">
                                <div className="min-w-0 flex-1">
                                    <TruncatedText
                                        text={label}
                                        className="font-semibold text-sm text-(--text-ink)"
                                    />
                                </div>
                                <span className="shrink-0 font-bold font-display text-base tabular-nums text-(--text-ink)">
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

            <p className="pt-1 text-xs text-(--text-muted)">
                Estimate if every eligible point is transferred.
            </p>
        </div>
    );
}
