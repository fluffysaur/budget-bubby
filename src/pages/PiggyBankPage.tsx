/**
 * PiggyBankPage Component
 * Dedicated Piggy Bank savings jars view (Plan -> Piggy and /piggy):
 * - Shelf of active piggies; the selected one sits on a stage card with Add Coin
 *   (typed amount, no presets) and a happy hop when the coin lands
 * - Show one active piggy on the Home card (per device) via the actions menu
 * - Full celebration (once per piggy) + 1-tap spotlight smash; early crack-open after confirm
 * - Trophy shelf for smashed piggies with name, total, date and history
 */

import { useCallback, useMemo, useState } from "react";
import {
    Hammer,
    History,
    Pencil,
    PiggyBank as PiggyIcon,
    Pin,
    Plus,
    ShoppingBag,
    Trash2,
    Trophy,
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
    hasSeenFullCelebration,
    markFullCelebrationSeen,
    piggyProgress,
    piggySavedTotal,
    piggyTotal,
    readPinnedPiggyId,
    writePinnedPiggyId,
} from "../lib/piggyBank";
import { emitAppEvent } from "../lib/appEvents";
import { formatSGDTarget } from "../lib/currency";
import { formatDisplayDate } from "../lib/dateUtils";
import {
    playCoinClinkSound,
    playPiggyPoopSound,
    playSuccessSound,
} from "../lib/soundEffects";
import { useDeleteExpenseMutation } from "../hooks/finance/expenses";
import type { Expense, PiggyBank, PiggyCoin } from "../types/finance";
import {
    ActionMenu,
    Alert,
    Badge,
    Button,
    Card,
    ConfettiBurst,
    ConfirmModal,
    CurrencyText,
    EmptyStateCard,
    MetaList,
    MeterBar,
    PageHeader,
    QueryErrorAlert,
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

const NO_PIGGIES: PiggyBank[] = [];
const NO_COINS: PiggyCoin[] = [];

export interface PiggyBankPageProps {
    embedded?: boolean;
    className?: string;
}

export function PiggyBankPage({
    embedded = false,
    className = "",
}: PiggyBankPageProps) {
    const { isMockMode, members: ctxMembers } = useHousehold();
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
    const [poopCounts, setPoopCounts] = useState<Record<string, number>>({});
    const [bouncingId, setBouncingId] = useState<string | null>(null);
    const [showConfetti, setShowConfetti] = useState(false);
    const [undoToast, setUndoToast] = useState<DroppedCoinToastData | null>(
        null,
    );

    const [modalOpen, setModalOpen] = useState(false);
    const [editingPiggy, setEditingPiggy] = useState<PiggyBank | null>(null);
    const [dropPiggy, setDropPiggy] = useState<PiggyBank | null>(null);
    const [spendPiggy, setSpendPiggy] = useState<PiggyBank | null>(null);
    const [historyPiggy, setHistoryPiggy] = useState<PiggyBank | null>(null);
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

    const activePiggies = useMemo(
        () => piggies.filter((p) => !p.smashed_at),
        [piggies],
    );
    const smashedPiggies = useMemo(
        () =>
            piggies
                .filter((p) => Boolean(p.smashed_at))
                .slice()
                .sort((a, b) =>
                    (a.smashed_at ?? "") < (b.smashed_at ?? "") ? 1 : -1,
                ),
        [piggies],
    );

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
                };
            }),
        [activePiggies, coins],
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
            {
                id: "history",
                label: "History",
                icon: <History className="h-4 w-4" />,
                onSelect: () => setHistoryPiggy(piggy),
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

        return { piggy, progress, manageable, ownerLabel, menuItems };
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
                setPoopCounts((prev) => ({
                    ...prev,
                    [piggy.id]: 0,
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

    const handleConfirmSmash = useCallback(async () => {
        if (!smashTarget) return;
        await smashMutation.mutateAsync({
            id: smashTarget.piggy.id,
            smashedBy: currentMemberId,
        });
        if (pinnedId === smashTarget.piggy.id) {
            setPinnedId(null);
            writePinnedPiggyId(null);
        }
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

            {!embedded ? (
                <PageHeader
                    title="Piggy Bank"
                    actions={
                        !tableUnavailable ? (
                            <Button
                                variant="primary"
                                className="w-full sm:w-auto"
                                leftIcon={
                                    <Plus
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                                onClick={handleOpenCreate}
                                data-testid="new-piggy-btn"
                            >
                                New Piggy
                            </Button>
                        ) : undefined
                    }
                />
            ) : (
                !tableUnavailable && (
                    <div className="flex items-center justify-end">
                        <Button
                            variant="primary"
                            size="sm"
                            className="w-full sm:w-auto"
                            leftIcon={
                                <Plus
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2.5}
                                />
                            }
                            onClick={handleOpenCreate}
                            data-testid="new-piggy-btn"
                        >
                            New Piggy
                        </Button>
                    </div>
                )
            )}

            {isError && (
                <QueryErrorAlert error={error} onRetry={() => void refetch()} />
            )}

            {tableUnavailable ? (
                <Alert variant="info" title="Piggy Bank">
                    Piggy Bank will appear once the database update is applied.
                </Alert>
            ) : isLoading && !data ? (
                <div className="space-y-4">
                    <Card
                        variant="cream"
                        elevation="sm"
                        className="h-24 animate-pulse"
                    />
                    <Card
                        variant="cream"
                        elevation="sm"
                        className="h-72 animate-pulse"
                    />
                </div>
            ) : activePiggies.length === 0 && smashedPiggies.length === 0 ? (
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
            ) : (
                <>
                    {activePiggies.length === 0 || !stage ? (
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
                        <div className="mx-auto w-full max-w-md space-y-4">
                            <PiggyShelf
                                items={shelfItems}
                                selectedId={stage.piggy.id}
                                onSelect={setSelectedId}
                                onCreate={handleOpenCreate}
                            />

                            <Card
                                variant="white"
                                elevation="tactile"
                                padding="md"
                                data-testid={`piggy-card-${stage.piggy.id}`}
                                className="flex flex-col items-center gap-2 rounded-3xl text-center"
                            >
                                <div className="flex w-full items-center justify-between gap-2">
                                    <Badge
                                        variant="blush"
                                        size="sm"
                                        className="shrink-0"
                                    >
                                        {stage.ownerLabel}
                                    </Badge>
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
                                    poopKey={poopCounts[stage.piggy.id] ?? 0}
                                    bouncing={bouncingId === stage.piggy.id}
                                />

                                <h3 className="w-full text-lg font-black font-display text-(--text-ink)">
                                    <TruncatedText text={stage.piggy.name} />
                                </h3>
                                <div className="flex items-baseline justify-center gap-1.5">
                                    <CurrencyText
                                        formatted={formatSGDTarget(
                                            stage.progress.total,
                                        )}
                                        size="lg"
                                        tone={
                                            stage.progress.isFull
                                                ? "positive"
                                                : "default"
                                        }
                                    />
                                    <span className="text-xs font-bold text-(--text-muted)">
                                        /{" "}
                                        <CurrencyText
                                            formatted={formatSGDTarget(
                                                stage.progress.target,
                                            )}
                                        />
                                    </span>
                                </div>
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
                                                className="min-h-11 min-w-11 shrink-0 rounded-2xl"
                                                aria-label={`Add coin to ${stage.piggy.name}`}
                                                data-testid={`add-coin-btn-${stage.piggy.id}`}
                                                onClick={() =>
                                                    setDropPiggy(stage.piggy)
                                                }
                                            >
                                                <Plus className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="secondary"
                                                size="md"
                                                className="min-h-11 rounded-2xl"
                                                leftIcon={
                                                    <ShoppingBag className="h-4 w-4" />
                                                }
                                                data-testid={`spend-piggy-btn-${stage.piggy.id}`}
                                                onClick={() =>
                                                    setSpendPiggy(stage.piggy)
                                                }
                                            >
                                                Spend
                                            </Button>
                                            <Button
                                                variant="primary"
                                                size="md"
                                                className="min-h-11 flex-1 rounded-2xl bg-(--pastel-mint) text-(--text-on-pastel) hover:bg-(--accent-mint) hover:text-(--text-on-pastel)"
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
                                        <div className="flex w-full items-center gap-2">
                                            <Button
                                                variant="primary"
                                                size="md"
                                                className="min-h-11 flex-1 rounded-2xl bg-(--pastel-butter) text-(--text-on-pastel) hover:bg-(--accent-butter) hover:text-(--text-on-pastel)"
                                                leftIcon={
                                                    <Plus className="h-4 w-4" />
                                                }
                                                data-testid={`add-coin-btn-${stage.piggy.id}`}
                                                onClick={() =>
                                                    setDropPiggy(stage.piggy)
                                                }
                                            >
                                                Add Coin
                                            </Button>
                                            {stage.progress.total > 0 && (
                                                <Button
                                                    variant="secondary"
                                                    size="md"
                                                    className="min-h-11 rounded-2xl"
                                                    leftIcon={
                                                        <ShoppingBag className="h-4 w-4" />
                                                    }
                                                    data-testid={`spend-piggy-btn-${stage.piggy.id}`}
                                                    onClick={() =>
                                                        setSpendPiggy(
                                                            stage.piggy,
                                                        )
                                                    }
                                                >
                                                    Spend
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                            </Card>
                        </div>
                    )}

                    {smashedPiggies.length > 0 && (
                        <section
                            aria-label="Trophy Shelf"
                            data-testid="piggy-trophy-shelf"
                            className="space-y-3 pt-2"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <Trophy className="h-4 w-4 text-(--text-ink)" />
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                        Trophy Shelf
                                    </h2>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {smashedPiggies.map((piggy) => {
                                    const total = piggySavedTotal(
                                        coins,
                                        piggy.id,
                                    );
                                    const smashedDate = piggy.smashed_at
                                        ? formatDisplayDate(piggy.smashed_at)
                                        : "";
                                    return (
                                        <Card
                                            key={piggy.id}
                                            variant="cream"
                                            elevation="sm"
                                            padding="sm"
                                            data-testid={`trophy-card-${piggy.id}`}
                                            className="flex items-center gap-3"
                                        >
                                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--pastel-pink-light)">
                                                <PiggyArt
                                                    mood="smashed"
                                                    size="sm"
                                                    className="h-12 w-12"
                                                />
                                            </div>
                                            <div className="min-w-0 flex-1 space-y-0.5">
                                                <h3 className="text-sm font-black text-(--text-ink)">
                                                    <TruncatedText
                                                        text={piggy.name}
                                                    />
                                                </h3>
                                                <p className="text-sm font-black text-(--text-ink)">
                                                    <CurrencyText
                                                        amount={total}
                                                    />
                                                </p>
                                                <MetaList
                                                    items={[
                                                        smashedDate,
                                                        piggy.owner_id === null
                                                            ? "Shared"
                                                            : (memberMap.get(
                                                                  piggy.owner_id,
                                                              ) ?? "Personal"),
                                                    ]}
                                                    className="text-2xs text-(--text-muted)"
                                                />
                                            </div>
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                aria-label={`View history for ${piggy.name}`}
                                                onClick={() =>
                                                    setHistoryPiggy(piggy)
                                                }
                                                className="shrink-0"
                                            >
                                                <History className="h-4 w-4" />
                                            </Button>
                                        </Card>
                                    );
                                })}
                            </div>
                        </section>
                    )}
                </>
            )}

            <AddEditPiggyModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                initialPiggy={editingPiggy}
                currentMemberId={currentMemberId}
                onCreate={async (input) => {
                    await createMutation.mutateAsync(input);
                }}
                onUpdate={async (id, updates) => {
                    await updateMutation.mutateAsync({ id, updates });
                }}
            />

            <PiggyHistoryModal
                isOpen={Boolean(historyPiggy)}
                onClose={() => setHistoryPiggy(null)}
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
                subtitle={
                    deletingPiggy
                        ? `Remove "${deletingPiggy.name}" and its coin history?`
                        : undefined
                }
                confirmLabel="Delete"
                variant="danger"
            />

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
                subtitle={
                    earlyConfirmPiggy
                        ? `"${earlyConfirmPiggy.name}" isn't full yet. Crack it open anyway?`
                        : undefined
                }
                confirmLabel="Crack open"
                variant="warning"
            />

            <PiggySmashStage
                isOpen={Boolean(smashTarget)}
                piggyName={smashTarget?.piggy.name ?? ""}
                total={smashTarget?.total ?? 0}
                mode={smashTarget?.mode ?? "full"}
                onConfirmSmash={handleConfirmSmash}
                onSpendFirst={() => {
                    if (!smashTarget) return;
                    const target = smashTarget.piggy;
                    setSmashTarget(null);
                    setSpendPiggy(target);
                }}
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

            <ExpenseFormModal
                isOpen={Boolean(spendPiggy)}
                piggySpendTarget={
                    spendPiggy
                        ? {
                              id: spendPiggy.id,
                              name: spendPiggy.name,
                              balance: piggyTotal(coins, spendPiggy.id),
                              isShared: spendPiggy.owner_id === null,
                              isFull: piggyProgress(
                                  piggyTotal(coins, spendPiggy.id),
                                  spendPiggy.target_amount,
                              ).isFull,
                          }
                        : null
                }
                onClose={() => setSpendPiggy(null)}
                onExpenseAdded={() => {
                    if (!spendPiggy) return;
                    const pid = spendPiggy.id;
                    setPoopCounts((prev) => ({
                        ...prev,
                        [pid]: (prev[pid] ?? 0) + 1,
                    }));
                    setDropCounts((prev) => ({
                        ...prev,
                        [pid]: 0,
                    }));
                    try {
                        playPiggyPoopSound();
                    } catch {
                        // Audio optional
                    }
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
