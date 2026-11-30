import { useMemo } from "react";
import { ArrowRightLeft, Plane, Trash2 } from "lucide-react";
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
import { formatSGD } from "../../../lib/currency";
import {
    AnimatedModal,
    Badge,
    Button,
    MetaFigure,
    MetaList,
    ModalBody,
    ModalHeader,
    TruncatedText,
} from "../../ui";
import { MilesRedemptionEstimator } from "./MilesRedemptionEstimator";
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
    const contributingPools = useMemo(() => {
        if (!row || !airlineCode) return [];
        const ids = new Set(row.poolIds);
        return pools
            .filter((p) => ids.has(p.id))
            .map((pool) => ({
                pool,
                conversion: calculatePoolConversion(pool, airlineCode),
            }));
    }, [row, pools, airlineCode]);

    const airlineTransfers = useMemo(
        () =>
            airlineCode
                ? transfers.filter((t) => t.target_airline === airlineCode)
                : [],
        [transfers, airlineCode],
    );

    const label = getAirlineLabel(airlineCode);
    const memberName = (id: string) =>
        members.find((m) => m.id === id)?.display_name ?? "Member";

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-2xl"
            data-testid="miles-airline-sheet"
        >
            <ModalHeader
                title={label}
                icon={<Plane className="h-5 w-5" />}
                onClose={onClose}
                closeAriaLabel="Close airline"
            />
            <ModalBody>
                {row && airlineCode && (
                    <>
                        <section className="space-y-2">
                            <div className="text-3xl font-black font-display tracking-tight text-(--text-ink) tabular-nums">
                                {formatMilesCount(row.totalMiles)}
                            </div>
                            <MetaList
                                className="text-xs text-(--text-muted)"
                                items={[
                                    <span key="direct">
                                        Direct{" "}
                                        <MetaFigure>
                                            {formatMilesCount(row.directMiles)}
                                        </MetaFigure>
                                    </span>,
                                    <span key="bank">
                                        From transfers{" "}
                                        <MetaFigure>
                                            {formatMilesCount(
                                                row.bankConvertibleMiles,
                                            )}
                                        </MetaFigure>
                                    </span>,
                                    <span key="orphan">
                                        Orphan{" "}
                                        <MetaFigure>
                                            {formatMilesCount(row.orphanPoints)}
                                        </MetaFigure>
                                    </span>,
                                    <span key="fees">
                                        Fees{" "}
                                        <MetaFigure>
                                            {row.totalFeeSgd === 0
                                                ? "Free"
                                                : formatSGD(row.totalFeeSgd)}
                                        </MetaFigure>
                                    </span>,
                                ]}
                            />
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

                        <MilesRedemptionEstimator
                            airlineCode={airlineCode}
                            convertibleMiles={row.totalMiles}
                            perspective={perspective}
                            activeMemberId={activeMemberId}
                            onSetGoal={onSetGoal}
                        />

                        <section className="space-y-2">
                            <div className="flex items-center gap-2">
                                <h3 className="text-sm font-bold font-display text-(--text-ink)">
                                    Pools
                                </h3>
                                <Badge variant="lilac" size="sm">
                                    {contributingPools.length}
                                </Badge>
                            </div>
                            <div className="space-y-2">
                                {contributingPools.map(
                                    ({ pool, conversion }) => (
                                        <div
                                            key={pool.id}
                                            data-testid={`miles-sheet-pool-${pool.id}`}
                                            className="flex items-center gap-2 rounded-xl border border-(--border-subtle) bg-(--bg-cream) px-3 py-2"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <TruncatedText
                                                        text={pool.name}
                                                        className="font-bold text-sm text-(--text-ink)"
                                                    />
                                                    {showOwnerBadge && (
                                                        <Badge
                                                            variant="slate"
                                                            size="sm"
                                                            className="shrink-0"
                                                        >
                                                            {memberName(
                                                                pool.owner_id,
                                                            )}
                                                        </Badge>
                                                    )}
                                                </div>
                                                {pool.kind === "bank_points" &&
                                                    conversion.rule && (
                                                        <MetaList
                                                            className="text-xs text-(--text-muted)"
                                                            items={[
                                                                conversion.pointsToNextBlock >
                                                                    0 && (
                                                                    <span key="next">
                                                                        Next
                                                                        block{" "}
                                                                        <MetaFigure>
                                                                            {formatMilesCount(
                                                                                conversion.pointsToNextBlock,
                                                                            )}{" "}
                                                                            {
                                                                                pool.unit_label
                                                                            }
                                                                        </MetaFigure>
                                                                    </span>
                                                                ),
                                                                <span key="fee">
                                                                    Fee{" "}
                                                                    <MetaFigure>
                                                                        {conversion
                                                                            .rule
                                                                            .fee_sgd ===
                                                                        0
                                                                            ? "Free"
                                                                            : formatSGD(
                                                                                  conversion
                                                                                      .rule
                                                                                      .fee_sgd,
                                                                              )}
                                                                    </MetaFigure>
                                                                </span>,
                                                            ]}
                                                        />
                                                    )}
                                            </div>
                                            <span className="shrink-0 text-sm font-black font-display tabular-nums text-(--text-ink)">
                                                {formatMilesCount(
                                                    conversion.convertibleMiles,
                                                )}
                                            </span>
                                            {pool.kind === "bank_points" && (
                                                <Button
                                                    variant="secondary"
                                                    size="sm"
                                                    className="shrink-0"
                                                    leftIcon={
                                                        <ArrowRightLeft className="h-3.5 w-3.5" />
                                                    }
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
                                                    Transfer
                                                </Button>
                                            )}
                                        </div>
                                    ),
                                )}
                            </div>
                        </section>

                        <section className="space-y-2">
                            <div className="flex items-center gap-2">
                                <h3 className="text-sm font-bold font-display text-(--text-ink)">
                                    Transfers
                                </h3>
                                <Badge variant="slate" size="sm">
                                    {airlineTransfers.length}
                                </Badge>
                            </div>
                            {airlineTransfers.length === 0 ? (
                                <p className="text-xs text-(--text-muted)">
                                    No transfers logged.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {airlineTransfers.map((transfer) => {
                                        const sourceName =
                                            poolNameById.get(
                                                transfer.source_pool_id,
                                            ) ?? "Points Pool";
                                        return (
                                            <div
                                                key={transfer.id}
                                                className="flex items-center justify-between gap-3 rounded-xl border border-(--border-subtle) bg-(--bg-cream) px-3 py-2.5"
                                            >
                                                <div className="min-w-0 flex-1 space-y-0.5">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <TruncatedText
                                                            text={sourceName}
                                                            className="font-bold text-sm text-(--text-ink)"
                                                        />
                                                        <Badge
                                                            variant="slate"
                                                            size="sm"
                                                            className="shrink-0"
                                                        >
                                                            {
                                                                transfer.transferred_at
                                                            }
                                                        </Badge>
                                                    </div>
                                                    <MetaList
                                                        className="text-xs text-(--text-muted)"
                                                        items={[
                                                            <span key="spent">
                                                                Spent{" "}
                                                                <MetaFigure>
                                                                    {formatMilesCount(
                                                                        transfer.points_spent,
                                                                    )}
                                                                </MetaFigure>
                                                            </span>,
                                                            <span key="recv">
                                                                Received{" "}
                                                                <MetaFigure>
                                                                    {formatMilesCount(
                                                                        transfer.miles_received,
                                                                    )}
                                                                </MetaFigure>
                                                            </span>,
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
                                                </div>
                                                <Button
                                                    variant="ghost"
                                                    size="icon-sm"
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
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </ModalBody>
        </AnimatedModal>
    );
}
