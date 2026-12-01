import { useId, useMemo, useState } from "react";
import { ArrowRightLeft, ChevronDown, Plane, Trash2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import type {
    HouseholdMember,
    MilesPool,
    MilesTransfer,
    Perspective,
} from "../../../types/finance";
import {
    calculatePoolConversion,
    formatMilesCount,
    type AirlineOverviewRow,
} from "../../../lib/milesMath";
import { getAirlineLabel } from "../../../lib/milesPresets";
import { getMilesPoolLogo } from "../../../lib/milesLogos";
import { getPresetInitials } from "../../../lib/milesPresetSearch";
import { formatShortDate } from "../../../lib/milesFormat";
import { formatSGD } from "../../../lib/currency";
import { collapse } from "../../../lib/motion";
import {
    AnimatedModal,
    Badge,
    Button,
    Card,
    MetaFigure,
    MetaList,
    ModalBody,
    ModalHeader,
    StackedBar,
    TruncatedText,
} from "../../ui";
import { MilesRedemptionEstimator } from "./MilesRedemptionEstimator";
import { MilesPoolLogo } from "./MilesPoolLogo";
import type { MilesGoalDraft } from "./AddEditMilesGoalModal";

export interface MilesAirlineSheetProps {
    isOpen: boolean;
    onClose: () => void;
    airlineCode: string | null;
    row: AirlineOverviewRow | null;
    pools: MilesPool[];
    transfers: MilesTransfer[];
    poolNameById: Map<string, string>;
    members: HouseholdMember[];
    showOwnerBadge: boolean;
    perspective: Perspective;
    activeMemberId?: string;
    onSetGoal: (draft: MilesGoalDraft) => void;
    onTransferPool: (pool: MilesPool, airlineCode: string) => void;
    onDeleteTransfer: (transfer: MilesTransfer) => void;
}

export function MilesAirlineSheet({
    isOpen,
    onClose,
    airlineCode,
    row,
    pools,
    transfers,
    poolNameById,
    members,
    showOwnerBadge,
    perspective,
    activeMemberId,
    onSetGoal,
    onTransferPool,
    onDeleteTransfer,
}: MilesAirlineSheetProps) {
    const [transfersOpen, setTransfersOpen] = useState(false);
    const transfersPanelId = useId();

    const contributingPools = useMemo(() => {
        if (!row || !airlineCode) return [];
        const ids = new Set(row.poolIds);
        return pools
            .filter((p) => ids.has(p.id))
            .map((pool) => ({
                pool,
                conversion: calculatePoolConversion(pool, airlineCode),
            }))
            .sort(
                (a, b) =>
                    b.conversion.convertibleMiles -
                    a.conversion.convertibleMiles,
            );
    }, [row, pools, airlineCode]);

    const airlineTransfers = useMemo(
        () =>
            airlineCode
                ? transfers.filter((t) => t.target_airline === airlineCode)
                : [],
        [transfers, airlineCode],
    );

    const poolById = useMemo(
        () => new Map(pools.map((p) => [p.id, p])),
        [pools],
    );

    const label = getAirlineLabel(airlineCode);
    const headerLogo = airlineCode
        ? getMilesPoolLogo({
              kind: "airline",
              airline_code: airlineCode,
              preset_key: null,
              name: label,
          })
        : null;
    const memberName = (id: string) =>
        members.find((mem) => mem.id === id)?.display_name ?? "Member";

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-2xl"
            data-testid="miles-airline-sheet"
        >
            <ModalHeader
                title={label}
                icon={
                    headerLogo ? (
                        <img
                            src={headerLogo}
                            alt=""
                            aria-hidden="true"
                            className="h-full w-full rounded-[11px] object-cover"
                        />
                    ) : (
                        <Plane className="h-5 w-5" />
                    )
                }
                iconBgColor={headerLogo ? "bg-white" : undefined}
                onClose={onClose}
                closeAriaLabel="Close airline"
            />
            <ModalBody className="space-y-6">
                {row && airlineCode && (
                    <>
                        <section className="space-y-2.5">
                            <div className="text-4xl font-black font-display tracking-tight text-(--text-ink) tabular-nums">
                                {formatMilesCount(row.totalMiles)}
                            </div>
                            <StackedBar
                                size="md"
                                ariaLabel={`${label} miles by source`}
                                segments={[
                                    {
                                        id: "direct",
                                        label: `In ${label}`,
                                        value: row.directMiles,
                                        tone: "lilac",
                                    },
                                    {
                                        id: "bank",
                                        label: "From points",
                                        value: row.bankConvertibleMiles,
                                        tone: "mint",
                                    },
                                ]}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-(--text-muted)">
                                <span className="flex items-center gap-1.5">
                                    <span
                                        aria-hidden="true"
                                        className="h-2.5 w-2.5 rounded-[3px] border border-(--border-ink) bg-(--pastel-lilac)"
                                    />
                                    In {label}{" "}
                                    <MetaFigure>
                                        {formatMilesCount(row.directMiles)}
                                    </MetaFigure>
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span
                                        aria-hidden="true"
                                        className="h-2.5 w-2.5 rounded-[3px] border border-(--border-ink) bg-(--pastel-mint)"
                                    />
                                    From points{" "}
                                    <MetaFigure>
                                        {formatMilesCount(
                                            row.bankConvertibleMiles,
                                        )}
                                    </MetaFigure>
                                </span>
                            </div>
                            {showOwnerBadge && row.byOwner.length > 0 && (
                                <MetaList
                                    className="text-xs text-(--text-muted)"
                                    items={row.byOwner.map((share) => (
                                        <span key={share.ownerId}>
                                            {memberName(share.ownerId)}{" "}
                                            <MetaFigure>
                                                {formatMilesCount(share.miles)}
                                            </MetaFigure>
                                        </span>
                                    ))}
                                />
                            )}
                        </section>

                        <section className="space-y-3">
                            <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold font-display text-(--text-ink)">
                                    Miles Pools
                                </h3>
                                <Badge variant="slate" size="sm">
                                    {contributingPools.length}
                                </Badge>
                            </div>
                            <Card variant="white" elevation="sm" padding="none">
                                <ul className="divide-y-2 divide-(--border-subtle)">
                                    {contributingPools.map(
                                        ({ pool, conversion }) => {
                                            return (
                                                <li
                                                    key={pool.id}
                                                    data-testid={`miles-sheet-pool-${pool.id}`}
                                                    className="flex min-h-15 items-center gap-3 px-3 py-2.5"
                                                >
                                                    <MilesPoolLogo
                                                        name={pool.name}
                                                        kind={pool.kind}
                                                        airlineCode={
                                                            pool.airline_code
                                                        }
                                                        presetKey={
                                                            pool.preset_key
                                                        }
                                                        initials={getPresetInitials(
                                                            pool.name,
                                                        )}
                                                    />
                                                    <span className="min-w-0 flex-1">
                                                        <TruncatedText
                                                            text={pool.name}
                                                            className="text-sm font-bold text-(--text-ink)"
                                                        />
                                                        {showOwnerBadge && (
                                                            <span className="block text-xs text-(--text-muted)">
                                                                {memberName(
                                                                    pool.owner_id,
                                                                )}
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className="shrink-0 font-display text-[15px] font-black tabular-nums text-(--text-ink)">
                                                        {formatMilesCount(
                                                            conversion.convertibleMiles,
                                                        )}
                                                    </span>
                                                    {pool.kind ===
                                                    "bank_points" ? (
                                                        <Button
                                                            variant="secondary"
                                                            size="icon-sm"
                                                            className="shrink-0"
                                                            onClick={() =>
                                                                onTransferPool(
                                                                    pool,
                                                                    airlineCode,
                                                                )
                                                            }
                                                            disabled={
                                                                !conversion.canTransfer
                                                            }
                                                            aria-label={`Transfer ${pool.name}`}
                                                        >
                                                            <ArrowRightLeft className="h-4 w-4" />
                                                        </Button>
                                                    ) : (
                                                        <span
                                                            aria-hidden="true"
                                                            className="w-8 shrink-0"
                                                        />
                                                    )}
                                                </li>
                                            );
                                        },
                                    )}
                                </ul>
                            </Card>
                        </section>

                        <MilesRedemptionEstimator
                            airlineCode={airlineCode}
                            convertibleMiles={row.totalMiles}
                            perspective={perspective}
                            activeMemberId={activeMemberId}
                            onSetGoal={onSetGoal}
                        />

                        <section className="rounded-2xl border-2 border-(--border-ink) bg-(--bg-card)">
                            <button
                                type="button"
                                onClick={() => setTransfersOpen((v) => !v)}
                                aria-expanded={transfersOpen}
                                aria-controls={transfersPanelId}
                                className="flex min-h-12 w-full cursor-pointer items-center gap-2 px-3 text-left text-sm font-bold text-(--text-ink)"
                            >
                                <span className="min-w-0 flex-1">
                                    Transfers
                                </span>
                                <Badge variant="slate" size="sm">
                                    {airlineTransfers.length}
                                </Badge>
                                <ChevronDown
                                    aria-hidden="true"
                                    className={`h-4 w-4 shrink-0 transition-transform ${transfersOpen ? "rotate-180" : ""}`}
                                />
                            </button>
                            <AnimatePresence initial={false}>
                                {transfersOpen && (
                                    <m.div
                                        key="transfers"
                                        id={transfersPanelId}
                                        {...collapse}
                                    >
                                        <div className="border-t-2 border-(--border-subtle)">
                                            {airlineTransfers.length === 0 ? (
                                                <p className="px-3 py-3 text-xs text-(--text-muted)">
                                                    No transfers logged.
                                                </p>
                                            ) : (
                                                <ul className="divide-y-2 divide-(--border-subtle)">
                                                    {airlineTransfers.map(
                                                        (transfer) => {
                                                            const source =
                                                                poolById.get(
                                                                    transfer.source_pool_id,
                                                                );
                                                            const sourceName =
                                                                source?.name ??
                                                                poolNameById.get(
                                                                    transfer.source_pool_id,
                                                                ) ??
                                                                "Points Pool";
                                                            return (
                                                                <li
                                                                    key={
                                                                        transfer.id
                                                                    }
                                                                    className="flex items-center gap-3 py-2 pr-1 pl-3"
                                                                >
                                                                    <MilesPoolLogo
                                                                        name={
                                                                            sourceName
                                                                        }
                                                                        kind="bank_points"
                                                                        presetKey={
                                                                            source?.preset_key
                                                                        }
                                                                        initials={getPresetInitials(
                                                                            sourceName,
                                                                        )}
                                                                    />
                                                                    <span className="min-w-0 flex-1">
                                                                        <TruncatedText
                                                                            text={
                                                                                sourceName
                                                                            }
                                                                            className="text-sm font-bold text-(--text-ink)"
                                                                        />
                                                                        <MetaList
                                                                            nowrap
                                                                            className="text-xs text-(--text-muted)"
                                                                            items={[
                                                                                formatShortDate(
                                                                                    transfer.transferred_at,
                                                                                ),
                                                                                <span key="fee">
                                                                                    Fee{" "}
                                                                                    <MetaFigure>
                                                                                        {transfer.fee_sgd ===
                                                                                        0
                                                                                            ? "Free"
                                                                                            : formatSGD(
                                                                                                  transfer.fee_sgd,
                                                                                              )}
                                                                                    </MetaFigure>
                                                                                </span>,
                                                                            ]}
                                                                        />
                                                                    </span>
                                                                    <span className="shrink-0 font-display text-sm font-black tabular-nums text-(--text-ink)">
                                                                        +
                                                                        {formatMilesCount(
                                                                            transfer.miles_received,
                                                                        )}
                                                                    </span>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon-md"
                                                                        aria-label="Delete transfer"
                                                                        onClick={() =>
                                                                            onDeleteTransfer(
                                                                                transfer,
                                                                            )
                                                                        }
                                                                        className="shrink-0"
                                                                    >
                                                                        <Trash2 className="h-4 w-4 text-rose-600" />
                                                                    </Button>
                                                                </li>
                                                            );
                                                        },
                                                    )}
                                                </ul>
                                            )}
                                        </div>
                                    </m.div>
                                )}
                            </AnimatePresence>
                        </section>
                    </>
                )}
            </ModalBody>
        </AnimatedModal>
    );
}
