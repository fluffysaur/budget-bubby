/**
 * PiggyBankPage Component
 * Dedicated Piggy Bank savings jars view (Plan -> Piggy and /piggy):
 * - The selected piggy leads with its total and Drop Coin (typed amount, no
 *   presets), with a happy hop when the coin lands; a shelf below picks another
 * - Show one active piggy on the Home card (per device) via the actions menu
 * - Full celebration (once per piggy) + 1-tap spotlight smash; early crack-open after confirm
 * - Coin History and Trophies (smashed piggies) open in sheets
 */

import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ChevronRight,
    Coins,
    Hammer,
    Pencil,
    PiggyBank as PiggyIcon,
    Pin,
    Plus,
    Trash2,
    Trophy,
    type LucideIcon,
} from "lucide-react";
import { useHousehold } from "../context/HouseholdContext";
import { useLazyMockDefaults } from "../hooks/useLazyMockDefaults";
import { useLoggedInMember } from "../hooks/useLoggedInMember";
import {
    useAddPiggyCoinMutation,
    useCreatePiggyMutation,
    useDeletePiggyCoinMutation,
    useDeletePiggyMutation,
    usePiggyBanksQuery,
    useSmashPiggyMutation,
    useUpdatePiggyMutation,
} from "../hooks/finance/piggy";
import {
    canManagePiggy,
    filterPiggiesForPerspective,
    hasSeenFullCelebration,
    markFullCelebrationSeen,
    piggyProgress,
    piggyTotal,
    readPinnedPiggyId,
    writePinnedPiggyId,
} from "../lib/piggyBank";
import { emitAppEvent } from "../lib/appEvents";
import { formatSGDTarget } from "../lib/currency";
import { playCoinClinkSound, playSuccessSound } from "../lib/soundEffects";
import { useDeleteExpenseMutation } from "../hooks/finance/expenses";
import type {
    Expense,
    PiggyBank,
    PiggyCoin,
    SavingsGoal,
} from "../types/finance";
import {
    ActionMenu,
    Alert,
    Badge,
    Button,
    Card,
    ConfettiBurst,
    ConfirmModal,
    CurrencyText,
    DetailSheet,
    EmptyStateCard,
    MeterBar,
    PageHeader,
    QueryErrorAlert,
    Skeleton,
    TruncatedText,
    type ActionMenuItem,
} from "../components/ui";
import { AddEditPiggyModal } from "../components/piggy/AddEditPiggyModal";
import { ExpenseFormModal } from "../components/expenses/ExpenseFormModal";
import {
    CoinUndoToast,
    type DroppedCoinToastData,
} from "../components/piggy/CoinUndoToast";
import { PiggyArt } from "../components/piggy/PiggyArt";
import { PiggyHistoryModal } from "../components/piggy/PiggyHistoryModal";
import { PiggyShelf } from "../components/piggy/PiggyShelf";
import { PiggySmashStage } from "../components/piggy/PiggySmashStage";
import { PiggyTrophyList } from "../components/piggy/PiggyTrophyList";
import { goalPath } from "../lib/sectionPaths";

const NO_PIGGIES: PiggyBank[] = [];
const NO_COINS: PiggyCoin[] = [];

export interface PiggyBankPageProps {
    embedded?: boolean;
    className?: string;
}

/** A row that opens a sheet, with how much is in it. */
function SheetRow({
    label,
    count,
    icon: Icon,
    tile,
    onOpen,
}: {
    label: string;
    count: number;
    icon: LucideIcon;
    tile: string;
    onOpen: () => void;
}) {
    return (
        <li>
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={onOpen}
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 text-left text-(--text-ink) transition-press active:scale-[0.99]"
            >
                <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tile}`}
                >
                    <Icon className="h-4 w-4" strokeWidth={2.5} />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {label}
                </span>{" "}
                <span className="shrink-0 font-num text-sm font-semibold text-(--text-muted)">
                    {count}
                </span>
                <ChevronRight
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                    strokeWidth={2.5}
                />
            </button>
        </li>
    );
}

export function PiggyBankPage({
    embedded = false,
    className = "",
}: PiggyBankPageProps) {
    const navigate = useNavigate();
    const {
        isMockMode,
        members: ctxMembers,
        perspective,
        activeMember,
    } = useHousehold();
    const { members: mockMembers } = useLazyMockDefaults(
        isMockMode && !(ctxMembers && ctxMembers.length > 0),
    );
    const { me, members } = useLoggedInMember(
        isMockMode ? mockMembers : undefined,
    );

    const { data, isLoading, isError, error, refetch } = usePiggyBanksQuery();

    const createMutation = useCreatePiggyMutation();
    const updateMutation = useUpdatePiggyMutation();
    const deleteMutation = useDeletePiggyMutation();
    const addCoinMutation = useAddPiggyCoinMutation();
    const deleteCoinMutation = useDeletePiggyCoinMutation();
    const deleteExpenseMutation = useDeleteExpenseMutation();
    const smashMutation = useSmashPiggyMutation();

    const [pinnedId, setPinnedId] = useState<string | null>(() =>
        readPinnedPiggyId(),
    );
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [dropCounts, setDropCounts] = useState<Record<string, number>>({});
    const [bouncingId, setBouncingId] = useState<string | null>(null);
    const [showConfetti, setShowConfetti] = useState(false);
    const [undoToast, setUndoToast] = useState<DroppedCoinToastData | null>(
        null,
    );

    const [modalOpen, setModalOpen] = useState(false);
    const [editingPiggy, setEditingPiggy] = useState<PiggyBank | null>(null);
    const [dropPiggy, setDropPiggy] = useState<PiggyBank | null>(null);
    // The id outlives the sheet, so its content stays while it slides away
    const [historyId, setHistoryId] = useState<string | null>(null);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [isTrophiesOpen, setIsTrophiesOpen] = useState(false);
    const [deletingPiggy, setDeletingPiggy] = useState<PiggyBank | null>(null);
    const [earlyConfirmPiggy, setEarlyConfirmPiggy] =
        useState<PiggyBank | null>(null);
    const [smashTarget, setSmashTarget] = useState<{
        piggy: PiggyBank;
        total: number;
        mode: "full" | "early";
    } | null>(null);

    const piggies = data?.piggies ?? NO_PIGGIES;
    const coins = data?.coins ?? NO_COINS;
    const tableUnavailable = Boolean(data?.tableUnavailable);
    const currentMemberId = me?.id ?? null;

    const memberMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const m of members) {
            map.set(m.id, m.display_name);
        }
        return map;
    }, [members]);

    const visiblePiggies = useMemo(
        () =>
            filterPiggiesForPerspective(piggies, perspective, activeMember?.id),
        [piggies, perspective, activeMember?.id],
    );

    const activePiggies = useMemo(
        () => visiblePiggies.filter((p) => !p.smashed_at),
        [visiblePiggies],
    );
    const smashedPiggies = useMemo(
        () =>
            visiblePiggies
                .filter((p) => Boolean(p.smashed_at))
                .slice()
                .sort((a, b) =>
                    (a.smashed_at ?? "") < (b.smashed_at ?? "") ? 1 : -1,
                ),
        [visiblePiggies],
    );
    const historyPiggy = piggies.find((p) => p.id === historyId) ?? null;
    const openHistory = (piggyId: string) => {
        setHistoryId(piggyId);
        setIsHistoryOpen(true);
    };

    const defaultIsShared =
        perspective === "household" ||
        !activeMember ||
        activeMember.id !== currentMemberId;

    const handleTogglePin = useCallback((piggyId: string) => {
        setPinnedId((prev) => {
            const next = prev === piggyId ? null : piggyId;
            writePinnedPiggyId(next);
            return next;
        });
    }, []);

    const shelfItems = useMemo(
        () =>
            activePiggies.map((piggy) => {
                const progress = piggyProgress(
                    piggyTotal(coins, piggy.id),
                    piggy.target_amount,
                );
                return {
                    piggy,
                    fill: progress.pct / 100,
                    isFull: progress.isFull,
                    isPinned: pinnedId === piggy.id,
                };
            }),
        [activePiggies, coins, pinnedId],
    );

    const stage = useMemo(() => {
        const piggy =
            activePiggies.find((p) => p.id === selectedId) ??
            activePiggies.find((p) => p.id === pinnedId) ??
            activePiggies[0];
        if (!piggy) return null;

        const progress = piggyProgress(
            piggyTotal(coins, piggy.id),
            piggy.target_amount,
        );
        const manageable = canManagePiggy(piggy, currentMemberId);
        const isPinned = pinnedId === piggy.id;
        const ownerLabel =
            piggy.owner_id === null
                ? "Shared"
                : (memberMap.get(piggy.owner_id) ?? "Personal");

        const menuItems: ActionMenuItem[] = [
            {
                id: "pin",
                label: isPinned ? "Remove from Home" : "Show on Home",
                icon: <Pin className="h-4 w-4" />,
                onSelect: () => handleTogglePin(piggy.id),
            },
        ];
        if (manageable) {
            menuItems.push({
                id: "edit",
                label: "Edit",
                icon: <Pencil className="h-4 w-4" />,
                onSelect: () => {
                    setEditingPiggy(piggy);
                    setModalOpen(true);
                },
            });
            if (!progress.isFull) {
                menuItems.push({
                    id: "crack-open",
                    label: "Crack open",
                    icon: <Hammer className="h-4 w-4" />,
                    onSelect: () => setEarlyConfirmPiggy(piggy),
                });
            }
            menuItems.push({
                id: "delete",
                label: "Delete",
                icon: <Trash2 className="h-4 w-4" />,
                destructive: true,
                onSelect: () => setDeletingPiggy(piggy),
            });
        }

        return { piggy, progress, manageable, isPinned, ownerLabel, menuItems };
    }, [
        activePiggies,
        selectedId,
        pinnedId,
        coins,
        currentMemberId,
        memberMap,
        handleTogglePin,
    ]);

    const handleDropCoin = useCallback(
        async (piggy: PiggyBank, expense: Expense) => {
            const currentTotal = piggyTotal(coins, piggy.id);
            const wasFull = currentTotal >= piggy.target_amount;
            try {
                const created = await addCoinMutation.mutateAsync({
                    piggy_id: piggy.id,
                    member_id: expense.payer_id || currentMemberId,
                    expense_id: expense.id,
                    amount: expense.amount,
                    note: expense.item,
                });
                setDropCounts((prev) => ({
                    ...prev,
                    [piggy.id]: (prev[piggy.id] ?? 0) + 1,
                }));
                try {
                    playCoinClinkSound();
                } catch {
                    // Audio optional
                }
                setUndoToast({
                    coinId: created.id,
                    piggyName: piggy.name,
                    amount: created.amount,
                });

                if (
                    !wasFull &&
                    currentTotal + expense.amount >= piggy.target_amount &&
                    !hasSeenFullCelebration(piggy.id)
                ) {
                    markFullCelebrationSeen(piggy.id);
                    setBouncingId(piggy.id);
                    setShowConfetti(true);
                    try {
                        playSuccessSound();
                    } catch {
                        // Audio optional
                    }
                    window.setTimeout(() => {
                        setBouncingId((curr) =>
                            curr === piggy.id ? null : curr,
                        );
                    }, 700);
                }
            } catch (err) {
                await deleteExpenseMutation
                    .mutateAsync(expense.id)
                    .catch(() => {});
                emitAppEvent("app:error", {
                    title: "Couldn't drop coin",
                    subtitle:
                        err instanceof Error ? err.message : "Try again soon",
                });
                throw err;
            }
        },
        [coins, addCoinMutation, deleteExpenseMutation, currentMemberId],
    );

    const handleUndoCoin = useCallback(
        async (coinId: string) => {
            try {
                await deleteCoinMutation.mutateAsync(coinId);
            } catch (err) {
                emitAppEvent("app:error", {
                    title: "Couldn't undo coin",
                    subtitle:
                        err instanceof Error ? err.message : "Try again soon",
                });
            }
        },
        [deleteCoinMutation],
    );

    const handleOpenCreate = useCallback(() => {
        setEditingPiggy(null);
        setModalOpen(true);
    }, []);

    const handleConfirmSmash =
        useCallback(async (): Promise<SavingsGoal | null> => {
            if (!smashTarget) return null;
            const res = await smashMutation.mutateAsync({
                id: smashTarget.piggy.id,
                smashedBy: currentMemberId,
            });
            if (pinnedId === smashTarget.piggy.id) {
                setPinnedId(null);
                writePinnedPiggyId(null);
            }
            return res.goal;
        }, [smashTarget, smashMutation, currentMemberId, pinnedId]);

    const handleConfirmDelete = useCallback(async () => {
        if (!deletingPiggy) return;
        await deleteMutation.mutateAsync(deletingPiggy.id);
        if (pinnedId === deletingPiggy.id) {
            setPinnedId(null);
            writePinnedPiggyId(null);
        }
        setDeletingPiggy(null);
    }, [deletingPiggy, deleteMutation, pinnedId]);

    const wrapClass = embedded
        ? `space-y-5 ${className}`
        : `space-y-5 pb-20 md:pb-12 ${className}`;

    return (
        <div className={wrapClass}>
            {showConfetti && (
                <ConfettiBurst onDone={() => setShowConfetti(false)} />
            )}

            {/* Adding lives on the shelf and the empty states */}
            {!embedded && <PageHeader title="Piggy Bank" />}

            {isError && (
                <QueryErrorAlert error={error} onRetry={() => void refetch()} />
            )}

            {tableUnavailable ? (
                <Alert variant="info" title="Piggy Bank">
                    Piggy Bank will appear once the database update is applied.
                </Alert>
            ) : isLoading && !data ? (
                <div
                    aria-hidden="true"
                    className="mx-auto w-full max-w-md space-y-4"
                >
                    <Card className="flex flex-col items-center gap-3">
                        <Skeleton className="h-36 w-36 rounded-full" />
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-[38px] w-48 max-w-full sm:h-[46px]" />
                        <Skeleton className="h-2.5 w-full rounded-full" />
                        <Skeleton className="h-11 w-full rounded-full" />
                    </Card>
                    <div className="flex gap-2">
                        {Array.from({ length: 3 }, (_, i) => (
                            <Skeleton
                                key={i}
                                className="h-20 w-20 shrink-0 rounded-2xl"
                            />
                        ))}
                    </div>
                </div>
            ) : (
                <div className="mx-auto w-full max-w-md space-y-4">
                    {activePiggies.length === 0 &&
                    smashedPiggies.length === 0 ? (
                        <EmptyStateCard
                            variant="blush"
                            icon={
                                <PiggyIcon
                                    className="h-6 w-6 text-(--text-ink)"
                                    strokeWidth={2.5}
                                />
                            }
                            title="No Piggies"
                            description="Start a piggy bank to drop spare coins."
                            action={
                                <Button
                                    variant="primary"
                                    size="md"
                                    leftIcon={<Plus className="h-4 w-4" />}
                                    onClick={handleOpenCreate}
                                >
                                    New Piggy
                                </Button>
                            }
                        />
                    ) : !stage ? (
                        <EmptyStateCard
                            compact
                            variant="blush"
                            icon={
                                <PiggyIcon
                                    className="h-5 w-5 text-(--text-ink)"
                                    strokeWidth={2.5}
                                />
                            }
                            title="No Active Piggies"
                            description="Start another piggy bank to keep dropping coins."
                            action={
                                <Button
                                    variant="primary"
                                    size="sm"
                                    leftIcon={<Plus className="h-4 w-4" />}
                                    onClick={handleOpenCreate}
                                >
                                    New Piggy
                                </Button>
                            }
                        />
                    ) : (
                        <>
                            <Card
                                data-testid={`piggy-card-${stage.piggy.id}`}
                                className="flex flex-col items-center gap-2 text-center"
                            >
                                <div className="flex w-full items-center justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-1.5">
                                        <Badge
                                            variant="blush"
                                            size="sm"
                                            className="shrink-0"
                                        >
                                            {stage.ownerLabel}
                                        </Badge>
                                        {stage.isPinned && (
                                            <Badge
                                                variant="butter"
                                                size="sm"
                                                icon={
                                                    <Pin
                                                        className="h-3 w-3"
                                                        strokeWidth={2.5}
                                                    />
                                                }
                                                data-testid={`piggy-pinned-badge-${stage.piggy.id}`}
                                                className="shrink-0"
                                            >
                                                Pinned
                                            </Badge>
                                        )}
                                    </div>
                                    <ActionMenu
                                        ariaLabel={`Actions for ${stage.piggy.name}`}
                                        data-testid={`piggy-menu-${stage.piggy.id}`}
                                        items={stage.menuItems}
                                    />
                                </div>

                                <PiggyArt
                                    mood={
                                        stage.progress.isFull ? "full" : "idle"
                                    }
                                    fill={stage.progress.pct / 100}
                                    size="lg"
                                    dropKey={dropCounts[stage.piggy.id] ?? 0}
                                    bouncing={bouncingId === stage.piggy.id}
                                />

                                <h3 className="flex w-full min-w-0 justify-center font-display text-lg font-bold text-(--text-ink)">
                                    <TruncatedText text={stage.piggy.name} />
                                </h3>
                                <div className="@container w-full text-center text-(--text-ink)">
                                    <CurrencyText
                                        formatted={formatSGDTarget(
                                            stage.progress.total,
                                        )}
                                        size="page"
                                        tone={
                                            stage.progress.isFull
                                                ? "positive"
                                                : "inherit"
                                        }
                                    />
                                </div>
                                <p className="text-sm font-medium text-(--text-muted)">
                                    of{" "}
                                    <CurrencyText
                                        className="font-semibold"
                                        formatted={formatSGDTarget(
                                            stage.progress.target,
                                        )}
                                    />
                                </p>
                                <MeterBar
                                    value={stage.progress.total}
                                    max={stage.progress.target}
                                    tone={stage.progress.isFull ? "ok" : "near"}
                                    aria-label={`${stage.piggy.name} progress`}
                                    className="mb-2 w-full"
                                />

                                {stage.manageable &&
                                    (stage.progress.isFull ? (
                                        <div className="flex w-full items-center gap-2">
                                            <Button
                                                variant="secondary"
                                                size="icon-md"
                                                className="shrink-0"
                                                aria-label={`Drop Coin into ${stage.piggy.name}`}
                                                data-testid={`add-coin-btn-${stage.piggy.id}`}
                                                onClick={() =>
                                                    setDropPiggy(stage.piggy)
                                                }
                                            >
                                                <Plus className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="primary"
                                                size="md"
                                                className="min-h-11 flex-1 bg-none bg-(--pastel-mint) hover:bg-(--accent-mint)"
                                                leftIcon={
                                                    <Hammer className="h-4 w-4" />
                                                }
                                                data-testid={`smash-btn-${stage.piggy.id}`}
                                                onClick={() =>
                                                    setSmashTarget({
                                                        piggy: stage.piggy,
                                                        total: stage.progress
                                                            .total,
                                                        mode: "full",
                                                    })
                                                }
                                            >
                                                Smash
                                            </Button>
                                        </div>
                                    ) : (
                                        <Button
                                            variant="primary"
                                            size="md"
                                            className="min-h-11 w-full"
                                            aria-label={`Drop Coin into ${stage.piggy.name}`}
                                            leftIcon={
                                                <Plus className="h-4 w-4" />
                                            }
                                            data-testid={`add-coin-btn-${stage.piggy.id}`}
                                            onClick={() =>
                                                setDropPiggy(stage.piggy)
                                            }
                                        >
                                            Drop Coin
                                        </Button>
                                    ))}
                            </Card>

                            <PiggyShelf
                                items={shelfItems}
                                selectedId={stage.piggy.id}
                                onSelect={setSelectedId}
                                onCreate={handleOpenCreate}
                            />
                        </>
                    )}

                    {(stage || smashedPiggies.length > 0) && (
                        <Card padding="none" className="px-3.5">
                            <ul className="divide-y divide-(--border-subtle)">
                                {stage && (
                                    <SheetRow
                                        label="Coin History"
                                        count={
                                            coins.filter(
                                                (c) =>
                                                    c.piggy_id ===
                                                    stage.piggy.id,
                                            ).length
                                        }
                                        icon={Coins}
                                        tile="bg-(--pastel-butter-light)"
                                        onOpen={() =>
                                            openHistory(stage.piggy.id)
                                        }
                                    />
                                )}
                                {smashedPiggies.length > 0 && (
                                    <SheetRow
                                        label="Trophies"
                                        count={smashedPiggies.length}
                                        icon={Trophy}
                                        tile="bg-(--pastel-pink-light)"
                                        onOpen={() => setIsTrophiesOpen(true)}
                                    />
                                )}
                            </ul>
                        </Card>
                    )}
                </div>
            )}

            <DetailSheet
                isOpen={isTrophiesOpen}
                onClose={() => setIsTrophiesOpen(false)}
                title="Trophies"
                icon={<Trophy className="h-4 w-4" strokeWidth={2.5} />}
                iconBgColor="bg-(--pastel-pink-light)"
                data-testid="piggy-trophy-shelf"
            >
                <PiggyTrophyList
                    piggies={smashedPiggies}
                    coins={coins}
                    memberNames={memberMap}
                    currentMemberId={currentMemberId}
                    onHistory={(piggy) => openHistory(piggy.id)}
                    onDelete={setDeletingPiggy}
                />
            </DetailSheet>

            <AddEditPiggyModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                initialPiggy={editingPiggy}
                currentMemberId={currentMemberId}
                defaultIsShared={defaultIsShared}
                onCreate={async (input) => {
                    await createMutation.mutateAsync(input);
                }}
                onUpdate={async (id, updates) => {
                    await updateMutation.mutateAsync({ id, updates });
                }}
            />

            <PiggyHistoryModal
                isOpen={isHistoryOpen}
                onClose={() => setIsHistoryOpen(false)}
                piggy={historyPiggy}
                coins={coins}
                members={members}
                canDeleteCoins={
                    historyPiggy
                        ? canManagePiggy(historyPiggy, currentMemberId)
                        : false
                }
                onDeleteCoin={async (coinId) => {
                    await deleteCoinMutation.mutateAsync(coinId);
                }}
            />

            <ConfirmModal
                isOpen={Boolean(deletingPiggy)}
                onClose={() => setDeletingPiggy(null)}
                onConfirm={handleConfirmDelete}
                title="Delete Piggy"
                confirmLabel="Delete"
                variant="danger"
            >
                {deletingPiggy && (
                    <p className="text-sm text-(--text-muted)">
                        Remove{" "}
                        <span className="font-semibold text-(--text-ink)">
                            {deletingPiggy.name}
                        </span>{" "}
                        and its coin history?
                    </p>
                )}
            </ConfirmModal>

            <ConfirmModal
                isOpen={Boolean(earlyConfirmPiggy)}
                onClose={() => setEarlyConfirmPiggy(null)}
                onConfirm={async () => {
                    if (!earlyConfirmPiggy) return;
                    const targetPiggy = earlyConfirmPiggy;
                    const total = piggyTotal(coins, targetPiggy.id);
                    setEarlyConfirmPiggy(null);
                    setSmashTarget({
                        piggy: targetPiggy,
                        total,
                        mode: "early",
                    });
                }}
                title="Crack Open Early?"
                confirmLabel="Crack open"
                variant="warning"
            >
                {earlyConfirmPiggy && (
                    <p className="text-sm text-(--text-muted)">
                        <span className="font-semibold text-(--text-ink)">
                            {earlyConfirmPiggy.name}
                        </span>{" "}
                        isn&apos;t full yet. Crack it open anyway?
                    </p>
                )}
            </ConfirmModal>

            <PiggySmashStage
                isOpen={Boolean(smashTarget)}
                piggyName={smashTarget?.piggy.name ?? ""}
                total={smashTarget?.total ?? 0}
                mode={smashTarget?.mode ?? "full"}
                onConfirmSmash={handleConfirmSmash}
                onSeeGoal={(goal) => navigate(goalPath(goal.id))}
                onStartNew={handleOpenCreate}
                onClose={() => setSmashTarget(null)}
            />

            <ExpenseFormModal
                isOpen={Boolean(dropPiggy)}
                piggyTarget={
                    dropPiggy
                        ? {
                              id: dropPiggy.id,
                              name: dropPiggy.name,
                              isFull: piggyProgress(
                                  piggyTotal(coins, dropPiggy.id),
                                  dropPiggy.target_amount,
                              ).isFull,
                          }
                        : null
                }
                onClose={() => setDropPiggy(null)}
                onExpenseAdded={async (created) => {
                    if (!dropPiggy) return;
                    await handleDropCoin(dropPiggy, created);
                }}
            />

            <CoinUndoToast
                toast={undoToast}
                onUndo={handleUndoCoin}
                onDismiss={() => setUndoToast(null)}
            />
        </div>
    );
}

export default PiggyBankPage;
