import { RefreshCw } from "lucide-react";
import type {
    AirlineOverviewRow,
    BalanceFreshness,
} from "../../../lib/milesMath";
import { formatMilesCount } from "../../../lib/milesMath";
import { formatAgeShort } from "../../../lib/milesFormat";
import { getAirlineLabel } from "../../../lib/milesPresets";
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
    onUpdate: () => void;
    updateDisabled?: boolean;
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
    onUpdate,
    updateDisabled = false,
}: MilesHeroProps) {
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
                                Best: {getAirlineLabel(best.airlineCode)}
                            </span>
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
            <Button
                variant={isStale ? "butter" : "primary"}
                size="lg"
                className="w-full min-h-11"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={onUpdate}
                disabled={updateDisabled}
            >
                Update Balances
                {isStale && freshness && (
                    <Badge variant="near" size="sm">
                        {formatAgeShort(freshness.daysAgo).replace(" ago", "")}{" "}
                        old
                    </Badge>
                )}
            </Button>
        </Card>
    );
}
