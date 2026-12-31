import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Hourglass, RefreshCw } from "lucide-react";
import type { HouseholdMember, MilesPool } from "../../../types/finance";
import { useBulkUpdateMilesBalancesMutation } from "../../../hooks/finance/miles";
import {
    formatMilesCount,
    getBalanceFreshness,
    getExpiryStatus,
} from "../../../lib/milesMath";
import { formatShortDate } from "../../../lib/milesFormat";
import { isTouchDevice } from "../../../lib/keypad";
import { getPresetInitials } from "../../../lib/milesPresetSearch";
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
import { MilesPoolLogo } from "./MilesPoolLogo";
import {
    Alert,
    AnimatedModal,
    Badge,
    Button,
    Card,
    Input,
    ModalBody,
    ModalFooter,
    ModalHeader,
    NumberField,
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
    const freshness = getBalanceFreshness([pool]);
    const staleDays = freshness?.isStale ? freshness.daysAgo : null;
    const expiryId = `miles-expiry-${pool.id}`;
    const attention = needsExpiryAttention(pool);
    const canExpire = !pool.never_expires;
    const showChange = change !== null && change !== 0;
    const hasLine2 = Boolean(ownerName) || showChange || canExpire;

    return (
        <li
            data-pool-id={pool.id}
            className="flex min-h-16 flex-col justify-center gap-2.5 px-3 py-2.5"
        >
            <div className="flex items-center gap-3">
                <span className="relative shrink-0">
                    <MilesPoolLogo
                        name={pool.name}
                        kind={pool.kind}
                        airlineCode={pool.airline_code}
                        presetKey={pool.preset_key}
                        initials={getPresetInitials(pool.name)}
                    />
                    {staleDays !== null && (
                        <span
                            role="img"
                            aria-label={`Updated ${staleDays} days ago`}
                            className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-(--tone-near) ring-2 ring-(--bg-card)"
                        />
                    )}
                </span>
                <div className="min-w-0 flex-1">
                    <TruncatedText
                        text={pool.name}
                        className="text-sm font-semibold text-(--text-ink)"
                    />
                    {hasLine2 && (
                        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-(--text-muted)">
                            {ownerName && (
                                <span className="min-w-0 truncate">
                                    {ownerName}
                                </span>
                            )}
                            {showChange && (
                                <span className="shrink-0 font-bold tabular-nums text-(--text-ink)">
                                    {formatSignedChange(change)}
                                </span>
                            )}
                            {canExpire && (
                                <button
                                    type="button"
                                    onClick={onToggleExpiry}
                                    aria-expanded={expiryOpen}
                                    aria-controls={expiryId}
                                    aria-label={`${pool.name} expiry`}
                                    className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1 font-semibold transition-colors after:absolute after:-inset-2.5 after:content-[''] ${
                                        attention && pool.next_expiry_date
                                            ? "rounded-full bg-(--tone-near-bg) px-1.5 text-(--tone-near-text)"
                                            : "hover:text-(--text-ink)"
                                    }`}
                                >
                                    {attention && pool.next_expiry_date ? (
                                        <>
                                            <Hourglass
                                                className="h-3 w-3"
                                                aria-hidden="true"
                                            />
                                            {formatShortDate(
                                                pool.next_expiry_date,
                                            )}
                                        </>
                                    ) : (
                                        "Expiry"
                                    )}
                                    <ChevronDown
                                        className={`h-3 w-3 transition-transform ${expiryOpen ? "rotate-180" : ""}`}
                                        aria-hidden="true"
                                    />
                                </button>
                            )}
                        </div>
                    )}
                </div>
                <NumberField
                    sizeVariant="sm"
                    containerClassName="w-30 shrink-0"
                    aria-label={`${pool.name} balance`}
                    value={draft.balance}
                    onValueChange={(balance) => onChange({ balance })}
                />
            </div>

            {canExpire && (
                <AnimatePresence initial={false}>
                    {expiryOpen && (
                        <m.div key="expiry" id={expiryId} {...collapse}>
                            <div className="grid grid-cols-2 gap-2.5">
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
                                <NumberField
                                    label="Expiring Amount"
                                    sizeVariant="sm"
                                    aria-label={`${pool.name} expiring amount`}
                                    value={draft.expiringPoints}
                                    onValueChange={(expiringPoints) =>
                                        onChange({ expiringPoints })
                                    }
                                />
                            </div>
                        </m.div>
                    )}
                </AnimatePresence>
            )}
        </li>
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
        for (const pool of current) {
            nextDrafts[pool.id] = createBalanceDraft(pool);
        }
        const focusInOthers =
            focusPoolId !== null &&
            groupPoolsForUpdate(current, activeMemberId).others.some(
                (p) => p.id === focusPoolId,
            );
        setDrafts(nextDrafts);
        // All closed: the date chip already flags pools expiring soon.
        setExpiryOpen({});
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
            if (isTouchDevice()) return;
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
            [pool.id]: !prev[pool.id],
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
    // Group headers say whose pools they are, except a mixed "Other Pools".
    const othersMixed = othersTitle === "Other Pools";
    const renderRow = (pool: MilesPool, inOthers: boolean) => (
        <PoolRow
            key={pool.id}
            pool={pool}
            draft={getDraft(pool)}
            ownerName={
                showOwnerBadge && inOthers && othersMixed
                    ? memberNameById.get(pool.owner_id)
                    : undefined
            }
            expiryOpen={expiryOpen[pool.id] ?? false}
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
                        {groups.mine.length > 0 && (
                            <Card
                                variant="white"
                                elevation="flat"
                                padding="none"
                            >
                                <ul className="divide-y divide-(--border-subtle)">
                                    {groups.mine.map((p) =>
                                        renderRow(p, false),
                                    )}
                                </ul>
                            </Card>
                        )}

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
                                {othersExpanded && (
                                    <Card
                                        variant="white"
                                        elevation="flat"
                                        padding="none"
                                    >
                                        <ul className="divide-y divide-(--border-subtle)">
                                            {groups.others.map((p) =>
                                                renderRow(p, true),
                                            )}
                                        </ul>
                                    </Card>
                                )}
                            </div>
                        )}
                    </div>
                </ModalBody>
                <ModalFooter>
                    <Button
                        type="button"
                        variant="secondary"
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
