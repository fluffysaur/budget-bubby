import { useMemo, useState } from "react";
import { Plane, Plus } from "lucide-react";
import type {
    HouseholdMember,
    MilesGoal,
    MilesPool,
    MilesPoolKind,
    MilesTransfer,
    Perspective,
} from "../../../types/finance";
import {
    buildAirlineOverview,
    filterMilesGoalsForPerspective,
    filterPoolsForPerspective,
    formatMilesCount,
    getBalanceFreshness,
    getSoonestExpiry,
} from "../../../lib/milesMath";
import { useHousehold } from "../../../context/HouseholdContext";
import { formatShortDate } from "../../../lib/milesFormat";
import { getBestAirlineDelta } from "../../../lib/milesBalanceUpdate";
import { AIRLINE_PROGRAMS, getAirlineLabel } from "../../../lib/milesPresets";
import {
    useDeleteMilesGoalMutation,
    useDeleteMilesPoolMutation,
    useDeleteMilesTransferMutation,
    useMilesGoalsQuery,
    useMilesPoolsQuery,
    useMilesTransfersQuery,
} from "../../../hooks/finance/miles";
import {
    Alert,
    Button,
    Card,
    ConfirmModal,
    DetailSheet,
    EmptyStateCard,
    QueryErrorAlert,
    Skeleton,
} from "../../ui";
import { MilesPoolList } from "./MilesPoolList";
import { AddEditMilesPoolModal } from "./AddEditMilesPoolModal";
import { UpdateMilesBalancesModal } from "./UpdateMilesBalancesModal";
import { LogMilesTransferModal } from "./LogMilesTransferModal";
import {
    AddEditMilesGoalModal,
    type MilesGoalDraft,
} from "./AddEditMilesGoalModal";
import { MilesGoalsSection } from "./MilesGoalsSection";
import { MilesHero, type MilesHeroDelta } from "./MilesHero";
import { MilesAirlineList } from "./MilesAirlineList";
import { MilesAirlineSheet } from "./MilesAirlineSheet";
import { MilesPoolSheet } from "./MilesPoolSheet";
import { StickerIcon } from "../../ui/stickers/StickerIcon";

export interface MilesTabSectionProps {
    members: HouseholdMember[];
    perspective: Perspective;
    activeMemberId?: string;
}

const EMPTY_POOLS: MilesPool[] = [];
const EMPTY_TRANSFERS: MilesTransfer[] = [];
const EMPTY_GOALS: MilesGoal[] = [];
const AIRLINE_CODES = AIRLINE_PROGRAMS.map((a) => a.code);

export function MilesTabSection({
    members,
    perspective,
    activeMemberId,
}: MilesTabSectionProps) {
    const {
        data: poolsResult,
        isLoading: poolsLoading,
        isError: poolsError,
        error: poolsErrorObj,
        refetch: refetchPools,
    } = useMilesPoolsQuery();
    const { data: transfersResult } = useMilesTransfersQuery();
    const { data: goalsResult } = useMilesGoalsQuery();

    const { currentMember } = useHousehold();
    const deletePoolMutation = useDeleteMilesPoolMutation();
    const deleteTransferMutation = useDeleteMilesTransferMutation();
    const deleteGoalMutation = useDeleteMilesGoalMutation();

    const [sheetAirline, setSheetAirline] = useState<string | null>(null);
    const [isSheetOpen, setIsSheetOpen] = useState(false);
    const [isAirlinesOpen, setIsAirlinesOpen] = useState(false);
    // The pool whose sheet is open
    const [openPoolId, setOpenPoolId] = useState<string | null>(null);
    const [transferAirline, setTransferAirline] = useState<string | null>(null);
    const [isPoolModalOpen, setIsPoolModalOpen] = useState(false);
    const [poolToEdit, setPoolToEdit] = useState<MilesPool | null>(null);
    const [addPoolKind, setAddPoolKind] = useState<MilesPoolKind | null>(null);
    const [poolToDelete, setPoolToDelete] = useState<MilesPool | null>(null);
    const [isBulkUpdateOpen, setIsBulkUpdateOpen] = useState(false);
    const [updateFocusPoolId, setUpdateFocusPoolId] = useState<string | null>(
        null,
    );
    const [balanceDelta, setBalanceDelta] = useState<MilesHeroDelta | null>(
        null,
    );
    const [transferSourcePool, setTransferSourcePool] =
        useState<MilesPool | null>(null);
    const [transferToDelete, setTransferToDelete] =
        useState<MilesTransfer | null>(null);
    const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
    const [goalToEdit, setGoalToEdit] = useState<MilesGoal | null>(null);
    const [goalDraft, setGoalDraft] = useState<MilesGoalDraft | null>(null);
    const [goalToDelete, setGoalToDelete] = useState<MilesGoal | null>(null);

    const allPools = poolsResult?.pools ?? EMPTY_POOLS;
    const allTransfers = transfersResult?.transfers ?? EMPTY_TRANSFERS;
    const allGoals = goalsResult?.goals ?? EMPTY_GOALS;
    const tablesAvailable = poolsResult?.available !== false;

    const visiblePools = useMemo(
        () => filterPoolsForPerspective(allPools, perspective, activeMemberId),
        [allPools, perspective, activeMemberId],
    );

    const airlinePools = useMemo(
        () => visiblePools.filter((p) => p.kind === "airline"),
        [visiblePools],
    );
    const pointsPools = useMemo(
        () => visiblePools.filter((p) => p.kind !== "airline"),
        [visiblePools],
    );

    const visiblePoolIds = useMemo(
        () => new Set(visiblePools.map((p) => p.id)),
        [visiblePools],
    );

    const visibleTransfers = useMemo(() => {
        if (perspective === "household" || !activeMemberId) {
            return allTransfers;
        }
        return allTransfers.filter((t) => visiblePoolIds.has(t.source_pool_id));
    }, [allTransfers, perspective, activeMemberId, visiblePoolIds]);

    const visibleGoals = useMemo(
        () =>
            filterMilesGoalsForPerspective(
                allGoals,
                perspective,
                activeMemberId,
            ),
        [allGoals, perspective, activeMemberId],
    );

    const overviewRows = useMemo(
        () => buildAirlineOverview(visiblePools, AIRLINE_CODES),
        [visiblePools],
    );
    const bestRow = overviewRows[0] ?? null;
    const milesByAirline = useMemo(
        () => new Map(overviewRows.map((r) => [r.airlineCode, r.totalMiles])),
        [overviewRows],
    );
    const sheetRow = useMemo(
        () => overviewRows.find((r) => r.airlineCode === sheetAirline) ?? null,
        [overviewRows, sheetAirline],
    );
    const soonestExpiry = useMemo(
        () => getSoonestExpiry(visiblePools),
        [visiblePools],
    );
    const freshness = useMemo(
        () => getBalanceFreshness(visiblePools),
        [visiblePools],
    );

    const showOwnerBadge = perspective === "household" && members.length > 1;
    const poolNameById = useMemo(
        () => new Map(allPools.map((p) => [p.id, p.name])),
        [allPools],
    );

    // Looked up so a save updates the open sheet, and a delete closes it
    const openPool = visiblePools.find((p) => p.id === openPoolId) ?? null;

    const handleOpenUpdate = (poolId: string | null) => {
        setUpdateFocusPoolId(poolId);
        setIsBulkUpdateOpen(true);
    };

    const handleOpenAddPool = (kind: MilesPoolKind | null = null) => {
        setPoolToEdit(null);
        setAddPoolKind(kind);
        setIsPoolModalOpen(true);
    };

    const handleOpenEditPool = (pool: MilesPool) => {
        setPoolToEdit(pool);
        setAddPoolKind(null);
        setIsPoolModalOpen(true);
    };

    const handleOpenAddGoal = (draft: MilesGoalDraft | null = null) => {
        setGoalToEdit(null);
        setGoalDraft(draft);
        setIsGoalModalOpen(true);
    };

    const handleOpenEditGoal = (goal: MilesGoal) => {
        setGoalToEdit(goal);
        setGoalDraft(null);
        setIsGoalModalOpen(true);
    };

    const expiryAlert = soonestExpiry
        ? (() => {
              const { pool, status } = soonestExpiry;
              const qty = pool.expiring_points
                  ? pool.expiring_points
                  : pool.balance;
              const unit =
                  pool.kind === "airline"
                      ? `${getAirlineLabel(pool.airline_code)} miles`
                      : pool.unit_label;
              const date = pool.next_expiry_date
                  ? formatShortDate(pool.next_expiry_date)
                  : "";
              return {
                  pool,
                  variant:
                      status === "expired"
                          ? ("danger" as const)
                          : ("warning" as const),
                  text:
                      status === "expired"
                          ? `${formatMilesCount(qty)} ${unit} expired ${date}`
                          : `${formatMilesCount(qty)} ${unit} expire ${date}`,
              };
          })()
        : null;

    if (poolsLoading && !poolsResult) {
        return (
            <div
                className="space-y-5"
                role="status"
                aria-label="Loading miles"
                data-testid="miles-loading"
            >
                <Card>
                    <Skeleton className="h-9 w-40 max-w-full" />
                    <Skeleton className="mt-2 h-4 w-28" />
                    <Skeleton className="mt-4 h-11 w-full rounded-xl" />
                </Card>
                <Card padding="none" className="px-3.5 py-3">
                    {Array.from({ length: 3 }, (_, i) => (
                        <Skeleton key={i} className="my-2 h-10 w-full" />
                    ))}
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {poolsError && (
                <QueryErrorAlert
                    error={poolsErrorObj}
                    onRetry={() => void refetchPools()}
                />
            )}

            {!tablesAvailable && (
                <Alert variant="info" title="Migration Needed">
                    Run{" "}
                    <code className="font-mono text-xs">
                        supabase/migrations/20261130120000_miles_tracker.sql
                    </code>{" "}
                    on your Supabase database to enable Miles tracking.
                </Alert>
            )}

            {expiryAlert && (
                <Alert
                    variant={expiryAlert.variant}
                    title={expiryAlert.text}
                    action={
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                                handleOpenUpdate(expiryAlert.pool.id)
                            }
                        >
                            Review
                        </Button>
                    }
                >
                    {expiryAlert.pool.name}
                </Alert>
            )}

            {visiblePools.length > 0 && (
                <MilesHero
                    best={bestRow}
                    freshness={freshness}
                    isCombined={showOwnerBadge}
                    delta={balanceDelta}
                    airlineCount={overviewRows.length}
                    onShowAirlines={() => setIsAirlinesOpen(true)}
                    onAddPool={() => handleOpenAddPool()}
                    onUpdate={() => handleOpenUpdate(null)}
                    actionsDisabled={!tablesAvailable}
                />
            )}

            <MilesGoalsSection
                goals={visibleGoals}
                allPools={allPools}
                members={members}
                onAddGoal={() => handleOpenAddGoal(null)}
                onEditGoal={handleOpenEditGoal}
                onDeleteGoal={(g) => setGoalToDelete(g)}
            />

            {poolsError && !poolsResult ? null : visiblePools.length === 0 ? (
                <EmptyStateCard
                    illustration={
                        <StickerIcon icon={Plane} className="h-14 w-14" />
                    }
                    title="No Pools"
                    description="Add a bank points or airline miles pool to start tracking."
                    action={
                        <Button
                            variant="primary"
                            leftIcon={<Plus className="h-4 w-4" />}
                            onClick={() => handleOpenAddPool()}
                            disabled={!tablesAvailable}
                        >
                            Add Pool
                        </Button>
                    }
                />
            ) : (
                <>
                    {(["airline", "bank_points"] as const).map((kind) => (
                        <MilesPoolList
                            key={kind}
                            kind={kind}
                            title={
                                kind === "airline"
                                    ? "Your Airlines"
                                    : "Your Points"
                            }
                            pools={
                                kind === "airline" ? airlinePools : pointsPools
                            }
                            members={members}
                            showOwnerBadge={showOwnerBadge}
                            addDisabled={!tablesAvailable}
                            onAdd={handleOpenAddPool}
                            onSelect={(pool) => setOpenPoolId(pool.id)}
                        />
                    ))}
                </>
            )}

            <DetailSheet
                isOpen={isAirlinesOpen}
                onClose={() => setIsAirlinesOpen(false)}
                title="All Airlines"
                icon={<Plane className="h-5 w-5" strokeWidth={2.5} />}
            >
                <MilesAirlineList
                    rows={overviewRows}
                    members={members}
                    splitByOwner={showOwnerBadge}
                    onSelect={(code) => {
                        setSheetAirline(code);
                        setIsSheetOpen(true);
                    }}
                />
            </DetailSheet>

            <MilesPoolSheet
                pool={openPool}
                members={members}
                showOwnerBadge={showOwnerBadge}
                onClose={() => setOpenPoolId(null)}
                onUpdate={(pool) => handleOpenUpdate(pool.id)}
                onTransfer={(pool) => {
                    setTransferAirline(null);
                    setTransferSourcePool(pool);
                }}
                onEdit={handleOpenEditPool}
                onDelete={(pool) => setPoolToDelete(pool)}
            />

            <MilesAirlineSheet
                isOpen={isSheetOpen}
                onClose={() => setIsSheetOpen(false)}
                airlineCode={sheetAirline}
                row={sheetRow}
                pools={visiblePools}
                transfers={visibleTransfers}
                poolNameById={poolNameById}
                members={members}
                showOwnerBadge={showOwnerBadge}
                perspective={perspective}
                activeMemberId={activeMemberId}
                onSetGoal={(draft) => {
                    setIsSheetOpen(false);
                    setIsAirlinesOpen(false);
                    handleOpenAddGoal(draft);
                }}
                onTransferPool={(pool, code) => {
                    setTransferAirline(code);
                    setTransferSourcePool(pool);
                }}
                onDeleteTransfer={(t) => setTransferToDelete(t)}
            />

            {/* Modals */}
            <AddEditMilesPoolModal
                isOpen={isPoolModalOpen}
                onClose={() => {
                    setIsPoolModalOpen(false);
                    setPoolToEdit(null);
                }}
                members={members}
                poolToEdit={poolToEdit}
                initialKind={addPoolKind}
                defaultOwnerId={activeMemberId}
            />

            <UpdateMilesBalancesModal
                isOpen={isBulkUpdateOpen}
                onClose={() => setIsBulkUpdateOpen(false)}
                pools={visiblePools}
                members={members}
                activeMemberId={activeMemberId ?? currentMember?.id}
                showOwnerBadge={showOwnerBadge}
                focusPoolId={updateFocusPoolId}
                onSaved={(before, after) =>
                    setBalanceDelta(
                        getBestAirlineDelta(before, after, AIRLINE_CODES),
                    )
                }
            />

            <LogMilesTransferModal
                isOpen={transferSourcePool !== null}
                onClose={() => setTransferSourcePool(null)}
                sourcePool={transferSourcePool}
                allPools={allPools}
                members={members}
                initialTargetAirline={transferAirline}
            />

            <AddEditMilesGoalModal
                isOpen={isGoalModalOpen}
                onClose={() => {
                    setIsGoalModalOpen(false);
                    setGoalToEdit(null);
                    setGoalDraft(null);
                }}
                members={members}
                goalToEdit={goalToEdit}
                initialDraft={goalDraft}
                defaultOwnerId={
                    perspective === "household"
                        ? null
                        : (activeMemberId ?? null)
                }
                defaultAirline={sheetAirline ?? bestRow?.airlineCode ?? "KF"}
                milesByAirline={milesByAirline}
                suggestionPassengers={perspective === "household" ? 2 : 1}
            />

            <ConfirmModal
                isOpen={poolToDelete !== null}
                onClose={() => setPoolToDelete(null)}
                onConfirm={async () => {
                    if (!poolToDelete) return;
                    await deletePoolMutation.mutateAsync(poolToDelete.id);
                    setPoolToDelete(null);
                }}
                title="Delete Pool"
                subtitle={poolToDelete?.name}
                variant="danger"
            >
                <p className="text-sm text-(--text-muted)">
                    Remove this miles pool and any transfers logged from it?
                </p>
            </ConfirmModal>

            <ConfirmModal
                isOpen={goalToDelete !== null}
                onClose={() => setGoalToDelete(null)}
                onConfirm={async () => {
                    if (!goalToDelete) return;
                    await deleteGoalMutation.mutateAsync(goalToDelete.id);
                    setGoalToDelete(null);
                }}
                title="Delete Goal"
                subtitle={goalToDelete?.name}
                variant="danger"
            >
                <p className="text-sm text-(--text-muted)">
                    Remove this miles goal from your tracker?
                </p>
            </ConfirmModal>

            <ConfirmModal
                isOpen={transferToDelete !== null}
                onClose={() => setTransferToDelete(null)}
                onConfirm={async () => {
                    if (!transferToDelete) return;
                    await deleteTransferMutation.mutateAsync(
                        transferToDelete.id,
                    );
                    setTransferToDelete(null);
                }}
                title="Delete Transfer"
                variant="danger"
            >
                <p className="text-sm text-(--text-muted)">
                    Delete this transfer log entry? Pool balances will not be
                    changed.
                </p>
            </ConfirmModal>
        </div>
    );
}
