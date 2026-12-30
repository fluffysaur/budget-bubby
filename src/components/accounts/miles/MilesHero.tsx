import { ChevronRight, Plus, RefreshCw } from "lucide-react";
import type {
    AirlineOverviewRow,
    BalanceFreshness,
} from "../../../lib/milesMath";
import { formatMilesCount } from "../../../lib/milesMath";
import { formatAgeShort } from "../../../lib/milesFormat";
import { getAirlineLabel } from "../../../lib/milesPresets";
import { figureStyle, MONEY_SIZE_CLASSES } from "../../../lib/moneyStyles";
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
    /** Number of reachable airlines, shown on the "All airlines" row. */
    airlineCount: number;
    onShowAirlines: () => void;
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
    onShowAirlines,
    onAddPool,
    onUpdate,
    actionsDisabled = false,
}: MilesHeroProps) {
    const isStale = freshness?.isStale ?? false;

    return (
        <div data-testid="miles-hero" className="@container px-0.5 py-1">
            {best ? (
                <>
                    <div
                        data-testid="miles-hero-figure"
                        className={`font-num tracking-tight whitespace-nowrap text-(--text-ink) ${MONEY_SIZE_CLASSES.page}`}
                        style={figureStyle(formatMilesCount(best.totalMiles))}
                    >
                        {formatMilesCount(best.totalMiles)}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-(--text-muted)">
                            {getAirlineLabel(best.airlineCode)} miles
                        </span>
                        {isCombined && (
                            <Badge variant="slate" size="sm">
                                Combined
                            </Badge>
                        )}
                    </div>
                </>
            ) : (
                <>
                    <div
                        data-testid="miles-hero-empty"
                        className="text-2xl font-extrabold font-display tracking-tight text-(--text-ink)"
                    >
                        No Airline Yet
                    </div>
                    <p className="text-sm text-(--text-muted)">
                        Add a transfer rule or airline pool.
                    </p>
                </>
            )}
            {freshness && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-(--text-muted)">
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

            {airlineCount > 0 && (
                <Card padding="none" className="mt-3 px-3.5">
                    <button
                        type="button"
                        onClick={onShowAirlines}
                        className="flex min-h-12 w-full cursor-pointer items-center gap-2 text-left text-sm font-bold text-(--text-ink) transition-press active:scale-[0.99]"
                    >
                        <span className="min-w-0 flex-1">All airlines</span>
                        <Badge variant="slate" size="sm" className="shrink-0">
                            {airlineCount}
                        </Badge>
                        <ChevronRight
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-(--text-muted)"
                        />
                    </button>
                </Card>
            )}

            <div className="mt-3 flex items-center gap-2">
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
        </div>
    );
}
