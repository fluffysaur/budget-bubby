/**
 * Compact Piggy Bank card on Home (DashboardPage). Shows the device-pinned
 * piggy, or falls back to the first active piggy, or a compact empty CTA card.
 * The whole card opens the Piggy tab, where coins are added.
 * Hidden completely when the DB tables aren't applied yet.
 */

import { useMemo } from "react";
import { ChevronRight, PiggyBank as PiggyIcon, Plus } from "lucide-react";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import { useHousehold } from "../../context/HouseholdContext";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import { usePiggyBanksQuery } from "../../hooks/finance/piggy";
import {
    filterPiggiesForPerspective,
    pickHomePiggy,
    piggyProgress,
    piggyTotal,
    readPinnedPiggyId,
} from "../../lib/piggyBank";
import { formatSGDTarget } from "../../lib/currency";
import type { PiggyBank, PiggyCoin } from "../../types/finance";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { MeterBar } from "../ui/MeterBar";
import { TruncatedText } from "../ui/TruncatedText";
import { PiggyArt } from "./PiggyArt";

const NO_PIGGIES: PiggyBank[] = [];
const NO_COINS: PiggyCoin[] = [];

export interface PiggyHomeCardProps {
    onOpenPiggy?: () => void;
}

export function PiggyHomeCard({ onOpenPiggy }: PiggyHomeCardProps) {
    const {
        isMockMode,
        members: ctxMembers,
        perspective,
        activeMember,
    } = useHousehold();
    const { members: mockMembers } = useLazyMockDefaults(
        isMockMode && !(ctxMembers && ctxMembers.length > 0),
    );
    const { me } = useLoggedInMember(isMockMode ? mockMembers : undefined);
    const { data, isLoading } = usePiggyBanksQuery();

    const piggies = data?.piggies ?? NO_PIGGIES;
    const coins = data?.coins ?? NO_COINS;
    const tableUnavailable = Boolean(data?.tableUnavailable);
    const currentMemberId = me?.id ?? null;

    const pinnedId = readPinnedPiggyId();
    const visiblePiggies = useMemo(
        () =>
            filterPiggiesForPerspective(
                piggies,
                perspective,
                activeMember?.id,
            ),
        [piggies, perspective, activeMember?.id],
    );
    const featured = useMemo(
        () =>
            pickHomePiggy(
                visiblePiggies,
                pinnedId,
                activeMember?.id ?? currentMemberId,
            ),
        [visiblePiggies, pinnedId, activeMember?.id, currentMemberId],
    );

    const progress = useMemo(() => {
        if (!featured) return null;
        const total = piggyTotal(coins, featured.id);
        return piggyProgress(total, featured.target_amount);
    }, [featured, coins]);

    if (tableUnavailable || (isLoading && !data)) {
        return null;
    }

    if (!featured || !progress) {
        return (
            <Card
                variant="blush"
                elevation="sm"
                padding="md"
                data-testid="piggy-home-empty"
                className="flex items-center justify-between gap-4"
            >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) shadow-cute-sm">
                        <PiggyIcon
                            className="h-5 w-5 text-(--text-ink)"
                            strokeWidth={2.5}
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-black font-display text-(--text-ink)">
                            Piggy Bank
                        </h3>
                        <p className="text-xs text-(--text-muted)">
                            Drop spare coins into a jar.
                        </p>
                    </div>
                </div>
                {onOpenPiggy && (
                    <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Plus className="h-4 w-4" />}
                        onClick={onOpenPiggy}
                        className="shrink-0"
                    >
                        Start Piggy
                    </Button>
                )}
            </Card>
        );
    }

    const interactive = Boolean(onOpenPiggy);

    return (
        <Card
            variant="white"
            elevation="tactile"
            padding="md"
            interactive={interactive}
            role={interactive ? "button" : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={
                interactive ? `Open Piggy Bank: ${featured.name}` : undefined
            }
            onClick={onOpenPiggy}
            onKeyDown={(e) => {
                if (!onOpenPiggy) return;
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenPiggy();
                }
            }}
            data-testid="piggy-home-card"
            className="flex items-center gap-3"
        >
            <PiggyArt
                mood={progress.isFull ? "full" : "idle"}
                fill={progress.pct / 100}
                size="sm"
                className="h-14 w-14 shrink-0"
            />

            <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-base font-black font-display text-(--text-ink)">
                    <TruncatedText text={featured.name} />
                </h3>
                <div className="flex items-baseline gap-1">
                    <CurrencyText
                        formatted={formatSGDTarget(progress.total)}
                        size="md"
                        tone={progress.isFull ? "positive" : "default"}
                        className="shrink-0"
                    />
                    <span className="shrink-0 text-xs font-bold text-(--text-muted)">
                        /{" "}
                        <CurrencyText
                            formatted={formatSGDTarget(progress.target)}
                        />
                    </span>
                </div>
                <MeterBar
                    value={progress.total}
                    max={progress.target}
                    tone={progress.isFull ? "ok" : "near"}
                    aria-label={`${featured.name} savings progress`}
                />
            </div>

            {interactive && (
                <ChevronRight
                    className="h-5 w-5 shrink-0 text-(--text-muted)"
                    strokeWidth={2.5}
                    aria-hidden="true"
                />
            )}
        </Card>
    );
}
