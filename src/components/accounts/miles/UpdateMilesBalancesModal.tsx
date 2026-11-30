import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import type { HouseholdMember, MilesPool } from "../../../types/finance";
import { useBulkUpdateMilesBalancesMutation } from "../../../hooks/finance/miles";
import { formatMilesCount, getExpiryStatus } from "../../../lib/milesMath";
import { formatAgeShort } from "../../../lib/milesFormat";
import {
    buildBalanceUpdates,
    createBalanceDraft,
    getBalanceChange,
    groupPoolsForUpdate,
    type BalanceDraft,
} from "../../../lib/milesBalanceUpdate";
import {
    collapse,
    m,
    AnimatePresence,
    prefersReducedMotion,
} from "../../../lib/motion";
import {
    Alert,
    AnimatedModal,
    Badge,
    Button,
    Input,
    MetaList,
    ModalBody,
    ModalFooter,
    ModalHeader,
    TruncatedText,
} from "../../ui";

/** Matches the mobile drawer slide-up so focus lands after it settles. */
const FOCUS_DELAY_MS = 260;

export interface UpdateMilesBalancesModalProps {
    isOpen: boolean;
    onClose: () => void;
    pools: MilesPool[];
    members: HouseholdMember[];
    activeMemberId?: string;
    showOwnerBadge: boolean;
    /** Pool whose balance is scrolled into view and focused on open. */
    focusPoolId?: string | null;
    /** Called after a successful save with the pools before and after. */
    onSaved?: (beforePools: MilesPool[], updatedPools: MilesPool[]) => void;
}

function formatSignedChange(value: number): string {
    const sign = value > 0 ? "+" : "−";
    return `${sign}${formatMilesCount(Math.abs(value))}`;
}

function needsExpiryAttention(pool: MilesPool): boolean {
    const { status } = getExpiryStatus(pool);
    return status === "expiring_soon" || status === "expired";
}

function poolAgeLabel(pool: MilesPool): string | null {
    const stamp = pool.updated_at ?? pool.created_at;
    const ms = stamp ? Date.parse(stamp) : Number.NaN;
    if (Number.isNaN(ms)) return null;
    const days = Math.max(0, Math.floor((Date.now() - ms) / 86_400_000));
    return `Updated ${formatAgeShort(days)}`;
}

interface PoolRowProps {
    pool: MilesPool;
    draft: BalanceDraft;
    ownerName?: string;
    expiryOpen: boolean;
    onToggleExpiry: () => void;
    onChange: (patch: Partial<BalanceDraft>) => void;
}

function PoolRow({
    pool,
    draft,
    ownerName,
    expiryOpen,
    onToggleExpiry,
    onChange,
}: PoolRowProps) {
    const change = getBalanceChange(pool, draft.balance);
    const age = poolAgeLabel(pool);
    const expiryId = `miles-expiry-${pool.id}`;

    return (
        <div
            data-pool-id={pool.id}
            className="rounded-xl border-2 border-(--border-subtle) bg-(--bg-cream) p-3 space-y-2"
        >
            <div className="flex items-center gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                    <TruncatedText
                        text={pool.name}
                        className="font-bold text-sm text-(--text-ink)"
                    />
                    <MetaList
                        className="text-xs text-(--text-muted)"
                        items={[
                            ...(ownerName
                                ? [<span key="owner">{ownerName}</span>]
                                : []),
                            ...(age ? [<span key="age">{age}</span>] : []),
                        ]}
                    />
                </div>
                <span className="shrink-0 text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                    {pool.unit_label}
                </span>
            </div>

            <Input
                type="text"
                inputMode="decimal"
                mono
                className="text-lg"
                aria-label={`${pool.name} balance`}
                value={draft.balance}
                onChange={(e) => onChange({ balance: e.target.value })}
            />
            {change !== null && change !== 0 && (
                <p className="text-xs font-bold tabular-nums text-(--text-muted)">
                    {formatSignedChange(change)}
                </p>
            )}

            {!pool.never_expires && (
                <div>
                    <button
                        type="button"
                        onClick={onToggleExpiry}
                        aria-expanded={expiryOpen}
                        aria-controls={expiryId}
                        className="flex min-h-11 cursor-pointer items-center gap-1 rounded-lg text-xs font-bold text-(--text-muted) transition-colors hover:text-(--text-ink)"
                    >
                        Expiry
                        <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${expiryOpen ? "rotate-180" : ""}`}
                            aria-hidden="true"
                        />
                    </button>
                    <AnimatePresence initial={false}>
                        {expiryOpen && (
                            <m.div key="expiry" id={expiryId} {...collapse}>
                                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                                    <Input
                                        label="Next Expiry"
                                        type="date"
                                        sizeVariant="sm"
                                        aria-label={`${pool.name} next expiry`}
                                        value={draft.nextExpiryDate}
                                        onChange={(e) =>
                                            onChange({
                                                nextExpiryDate: e.target.value,
                                            })
                                        }
                                    />
                                    <Input
                                        label="Expiring Amount"
                                        type="text"
                                        inputMode="decimal"
                                        sizeVariant="sm"
                                        mono
                                        aria-label={`${pool.name} expiring amount`}
                                        value={draft.expiringPoints}
                                        onChange={(e) =>
                                            onChange({
                                                expiringPoints: e.target.value,
                                            })
                                        }
                                    />
                                </div>
                            </m.div>
                        )}
                    </AnimatePresence>
                </div>
            )}
        </div>
    );
}

export function UpdateMilesBalancesModal({
    isOpen,
    onClose,
    pools,
    members,
    activeMemberId,
    showOwnerBadge,
    focusPoolId = null,
    onSaved,
}: UpdateMilesBalancesModalProps) {
    const bulkMutation = useBulkUpdateMilesBalancesMutation();
    const [drafts, setDrafts] = useState<Record<string, BalanceDraft>>({});
    const [touchedIds, setTouchedIds] = useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const [othersExpanded, setOthersExpanded] = useState(false);
    const [expiryOpen, setExpiryOpen] = useState<Record<string, boolean>>({});
    const [error, setError] = useState<string | null>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const poolsRef = useRef(pools);
    useEffect(() => {
        poolsRef.current = pools;
    }, [pools]);

    const groups = useMemo(
        () => groupPoolsForUpdate(pools, activeMemberId),
        [pools, activeMemberId],
    );

    const memberNameById = useMemo(
        () => new Map(members.map((m) => [m.id, m.display_name])),
        [members],
    );

    const othersTitle = useMemo(() => {
        const names = Array.from(
            new Set(
                groups.others
                    .map((p) => memberNameById.get(p.owner_id))
                    .filter((n): n is string => Boolean(n)),
            ),
        );
        return names.length === 1 ? `${names[0]}'s Pools` : "Other Pools";
    }, [groups.others, memberNameById]);

    // Fresh drafts each time the sheet opens.
    useEffect(() => {
        if (!isOpen) return;
        const current = poolsRef.current;
        const nextDrafts: Record<string, BalanceDraft> = {};
        const nextExpiry: Record<string, boolean> = {};
        for (const pool of current) {
            nextDrafts[pool.id] = createBalanceDraft(pool);
            nextExpiry[pool.id] = needsExpiryAttention(pool);
        }
        const focusInOthers =
            focusPoolId !== null &&
            groupPoolsForUpdate(current, activeMemberId).others.some(
                (p) => p.id === focusPoolId,
            );
        setDrafts(nextDrafts);
        setExpiryOpen(nextExpiry);
        setTouchedIds(new Set());
        setOthersExpanded(focusInOthers);
        setError(null);
    }, [isOpen, focusPoolId, activeMemberId]);

    // Bring the focused pool into view and focus its balance.
    useEffect(() => {
        if (!isOpen || !focusPoolId) return;
        const timer = window.setTimeout(() => {
            const row = Array.from(
                bodyRef.current?.querySelectorAll<HTMLElement>(
                    "[data-pool-id]",
                ) ?? [],
            ).find((el) => el.dataset.poolId === focusPoolId);
            if (!row) return;
            row.scrollIntoView({
                block: "center",
                behavior: prefersReducedMotion() ? "auto" : "smooth",
            });
            row.querySelector<HTMLInputElement>("input")?.focus({
                preventScroll: true,
            });
        }, FOCUS_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [isOpen, focusPoolId]);

    const getDraft = (pool: MilesPool): BalanceDraft =>
        drafts[pool.id] ?? createBalanceDraft(pool);

    const handleChange = (pool: MilesPool, patch: Partial<BalanceDraft>) => {
        setDrafts((prev) => ({
            ...prev,
            [pool.id]: {
                ...(prev[pool.id] ?? createBalanceDraft(pool)),
                ...patch,
            },
        }));
        setTouchedIds((prev) => {
            if (prev.has(pool.id)) return prev;
            const next = new Set(prev);
            next.add(pool.id);
            return next;
        });
    };

    const handleToggleExpiry = (pool: MilesPool) => {
        setExpiryOpen((prev) => ({
            ...prev,
            [pool.id]: !(prev[pool.id] ?? needsExpiryAttention(pool)),
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        const built = buildBalanceUpdates(groups, drafts, {
            othersExpanded,
            touchedIds,
        });
        if (!built.ok) {
            setError(built.error);
            return;
        }

        const before = pools;
        try {
            const updated = await bulkMutation.mutateAsync(built.updates);
            const updatedById = new Map(updated.map((p) => [p.id, p]));
            onSaved?.(
                before,
                before.map((p) => updatedById.get(p.id) ?? p),
            );
            onClose();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Could not update balances.",
            );
        }
    };

    const hasOthers = groups.others.length > 0;
    const renderRow = (pool: MilesPool) => (
        <PoolRow
            key={pool.id}
            pool={pool}
            draft={getDraft(pool)}
            ownerName={
                showOwnerBadge ? memberNameById.get(pool.owner_id) : undefined
            }
            expiryOpen={expiryOpen[pool.id] ?? needsExpiryAttention(pool)}
            onToggleExpiry={() => handleToggleExpiry(pool)}
            onChange={(patch) => handleChange(pool, patch)}
        />
    );

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-lg"
            isDirty={touchedIds.size > 0}
            data-testid="miles-update-sheet"
        >
            <form
                onSubmit={handleSubmit}
                className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
                <ModalHeader
                    title="Update Balances"
                    icon={<RefreshCw className="h-5 w-5" />}
                    iconBgColor="bg-(--pastel-mint-light)"
                    onClose={onClose}
                />
                <ModalBody className="space-y-3">
                    <div ref={bodyRef} className="space-y-3">
                        {error && (
                            <Alert variant="danger" title="Invalid Input">
                                {error}
                            </Alert>
                        )}

                        {hasOthers && groups.mine.length > 0 && (
                            <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                Yours
                            </h3>
                        )}
                        {groups.mine.map(renderRow)}

                        {hasOthers && (
                            <div className="space-y-3">
                                <button
                                    type="button"
                                    onClick={() => setOthersExpanded((v) => !v)}
                                    aria-expanded={othersExpanded}
                                    className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl text-left text-xs font-bold uppercase tracking-wider text-(--text-muted) transition-colors hover:text-(--text-ink)"
                                >
                                    <span className="min-w-0 flex-1">
                                        {othersTitle}
                                    </span>
                                    <Badge
                                        variant="slate"
                                        size="sm"
                                        className="shrink-0"
                                    >
                                        {groups.others.length}
                                    </Badge>
                                    <ChevronDown
                                        className={`h-4 w-4 shrink-0 transition-transform ${othersExpanded ? "rotate-180" : ""}`}
                                        aria-hidden="true"
                                    />
                                </button>
                                {othersExpanded && groups.others.map(renderRow)}
                            </div>
                        )}
                    </div>
                </ModalBody>
                <ModalFooter>
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        disabled={bulkMutation.isPending}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        isLoading={bulkMutation.isPending}
                        disabled={pools.length === 0}
                    >
                        Save Balances
                    </Button>
                </ModalFooter>
            </form>
        </AnimatedModal>
    );
}
