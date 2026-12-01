import { type ReactNode, useId, useState } from "react";
import { ChevronDown, Plus, RefreshCw } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import type {
    AirlineOverviewRow,
    BalanceFreshness,
} from "../../../lib/milesMath";
import { formatMilesCount } from "../../../lib/milesMath";
import { formatAgeShort } from "../../../lib/milesFormat";
import { getAirlineLabel } from "../../../lib/milesPresets";
import { collapse } from "../../../lib/motion";
import { Badge, Button, Card, DeltaBadge } from "../../ui";

export interface MilesHeroDelta {
    airlineCode: string;
    delta: number;
}

export interface MilesHeroProps {
    /** Null when no airline is reachable from the visible pools. */
    best: AirlineOverviewRow | null;
    freshness: BalanceFreshness | null;
    /** Household view with more than one member: the figure sums owners. */
    isCombined: boolean;
    /** Change in the best airline total after this visit's last save. */
    delta?: MilesHeroDelta | null;
    /** Number of reachable airlines, shown on the disclosure. */
    airlineCount: number;
    /** Per-airline estimates, revealed by "All airlines". */
    airlines: ReactNode;
    onAddPool: () => void;
    onUpdate: () => void;
    actionsDisabled?: boolean;
}

function formatSignedMiles(value: number): string {
    const sign = value > 0 ? "+" : "−";
    return `${sign}${formatMilesCount(Math.abs(value))}`;
}

export function MilesHero({
    best,
    freshness,
    isCombined,
    delta = null,
    airlineCount,
    airlines,
    onAddPool,
    onUpdate,
    actionsDisabled = false,
}: MilesHeroProps) {
    const [isOpen, setIsOpen] = useState(false);
    const panelId = useId();
    const isStale = freshness?.isStale ?? false;

    return (
        <Card
            variant="white"
            elevation="tactile"
            padding="md"
            data-testid="miles-hero"
            className="space-y-3"
        >
            <div className="space-y-2">
                {best ? (
                    <>
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                Miles Potential
                            </span>
                            <Badge variant="slate" size="sm">
                                {getAirlineLabel(best.airlineCode)}
                            </Badge>
                            {isCombined && (
                                <Badge variant="slate" size="sm">
                                    Combined
                                </Badge>
                            )}
                        </div>
                        <div
                            data-testid="miles-hero-figure"
                            className="text-4xl font-black font-display tracking-tight text-(--text-ink) tabular-nums"
                        >
                            {formatMilesCount(best.totalMiles)}
                        </div>
                    </>
                ) : (
                    <>
                        <div
                            data-testid="miles-hero-empty"
                            className="text-2xl font-black font-display tracking-tight text-(--text-ink)"
                        >
                            No Airline Yet
                        </div>
                        <p className="text-sm text-(--text-muted)">
                            Add a transfer rule or airline pool.
                        </p>
                    </>
                )}
                {freshness && (
                    <div className="flex items-center gap-2 flex-wrap text-xs text-(--text-muted)">
                        <span>Updated {formatAgeShort(freshness.daysAgo)}</span>
                        {delta && (
                            <span data-testid="miles-hero-delta">
                                <DeltaBadge
                                    value={delta.delta}
                                    goodWhen="up"
                                    display={formatSignedMiles(delta.delta)}
                                />
                            </span>
                        )}
                    </div>
                )}
            </div>

            {airlineCount > 0 && (
                <div className="rounded-xl border-2 border-(--border-ink) bg-(--bg-cream)">
                    <button
                        type="button"
                        onClick={() => setIsOpen((v) => !v)}
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 text-left text-sm font-bold text-(--text-ink)"
                    >
                        <span className="min-w-0 flex-1">All airlines</span>
                        <Badge variant="slate" size="sm">
                            {airlineCount}
                        </Badge>
                        <ChevronDown
                            aria-hidden="true"
                            className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
                        />
                    </button>
                    <AnimatePresence initial={false}>
                        {isOpen && (
                            <m.div key="airlines" id={panelId} {...collapse}>
                                <div className="border-t-2 border-(--border-subtle) bg-(--bg-card) p-1.5 rounded-b-[10px]">
                                    {airlines}
                                </div>
                            </m.div>
                        )}
                    </AnimatePresence>
                </div>
            )}

            <div className="flex items-center gap-2">
                <Button
                    variant="secondary"
                    className="min-h-11 flex-1 whitespace-nowrap"
                    leftIcon={<Plus className="h-4 w-4" strokeWidth={2.5} />}
                    onClick={onAddPool}
                    disabled={actionsDisabled}
                >
                    Add Pool
                </Button>
                <Button
                    variant={isStale ? "butter" : "primary"}
                    className="min-h-11 flex-1 whitespace-nowrap"
                    leftIcon={<RefreshCw className="h-4 w-4" />}
                    onClick={onUpdate}
                    disabled={actionsDisabled}
                >
                    Update Balances
                </Button>
            </div>
        </Card>
    );
}
