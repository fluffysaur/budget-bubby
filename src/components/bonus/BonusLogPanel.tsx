/**
 * BonusLogPanel Component (Plan › Bonus)
 * Dated bonus log for the household: year-to-date net split by person, then
 * slim year rows. The breakdown and each year's bonuses open in sheets, with
 * Log / Edit / Delete. While the bonus tables are missing it shows a setup
 * Alert and the legacy calculator instead.
 */

import { useCallback, useMemo, useState } from "react";
import { ChevronRight, Plus, Sparkles } from "lucide-react";
import { AnimatePresence } from "motion/react";
import {
    Alert,
    Button,
    Card,
    ConfirmModal,
    CurrencyText,
    DetailRows,
    DetailSheet,
    EmptyStateCard,
    Select,
    Skeleton,
    SkeletonListRow,
    TruncatedText,
    QueryErrorAlert,
} from "../ui";
import { StackedBar, type StackedBarTone } from "../ui/StackedBar";
import { BonusAllocationCollapsible } from "../budget/BonusAllocationCollapsible";
import { BonusRow } from "./BonusRow";
import { BonusFormModal, type BonusSavedInfo } from "./BonusFormModal";
import {
    BonusCelebration,
    type BonusCelebrationData,
} from "./BonusCelebration";
import { feedback } from "../../lib/delight/feedback";
import { useHousehold } from "../../context/HouseholdContext";
import { useBaseProfilesQuery } from "../../hooks/finance/budget";
import { useBonusEventsQuery } from "../../hooks/finance/settleUps";
import {
    BONUS_TYPE_LABELS,
    groupBonusesByYear,
    summarizeBonusesYtd,
} from "../../lib/bonusFormulas";
import { formatSGD } from "../../lib/currency";
import { getTodayDateString } from "../../lib/dateUtils";
import { financeService } from "../../services/financeService";
import type { BaseBudgetProfile, BonusEvent } from "../../types/finance";

const EMPTY_BONUSES: BonusEvent[] = [];
const EMPTY_PROFILES: BaseBudgetProfile[] = [];

const PERSON_TONES: { tone: StackedBarTone; dot: string }[] = [
    { tone: "lilac", dot: "bg-(--pastel-lilac)" },
    { tone: "mint", dot: "bg-(--pastel-mint)" },
    { tone: "butter", dot: "bg-(--pastel-butter)" },
    { tone: "coral", dot: "bg-(--pastel-coral)" },
];

export interface BonusLogPanelProps {
    className?: string;
}

export function BonusLogPanel({ className = "" }: BonusLogPanelProps) {
    const { perspective, members, activeMember, currentMember } =
        useHousehold();
    const {
        data: bonusData,
        isLoading,
        isError: bonusError,
        error: bonusErrorObj,
        refetch: refetchBonus,
    } = useBonusEventsQuery();
    const { data: profilesData } = useBaseProfilesQuery();

    const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
    const [editingEvent, setEditingEvent] = useState<BonusEvent | null>(null);
    const [deletingEvent, setDeletingEvent] = useState<BonusEvent | null>(null);
    const [celebration, setCelebration] = useState<BonusCelebrationData | null>(
        null,
    );
    const [selectedYear, setSelectedYear] = useState<number | null>(null);
    const [isBreakdownOpen, setIsBreakdownOpen] = useState<boolean>(false);
    const [openYear, setOpenYear] = useState<number | null>(null);

    const events = bonusData?.events ?? EMPTY_BONUSES;
    const profiles = profilesData ?? EMPTY_PROFILES;
    const available = bonusData?.available ?? true;

    const visibleEvents = useMemo(() => {
        if (perspective === "household") return events;
        if (!activeMember) return EMPTY_BONUSES;
        return events.filter((e) => e.recipient_id === activeMember.id);
    }, [events, perspective, activeMember]);

    const visibleMembers = useMemo(() => {
        if (perspective === "household") return members;
        return activeMember ? [activeMember] : [];
    }, [members, perspective, activeMember]);

    const currentYear = Number(getTodayDateString().slice(0, 4));
    const groups = useMemo(
        () => groupBonusesByYear(visibleEvents),
        [visibleEvents],
    );
    const years = useMemo(() => {
        const set = new Set<number>(groups.map((g) => g.year));
        set.add(currentYear);
        return Array.from(set).sort((a, b) => b - a);
    }, [groups, currentYear]);
    const ytdYear = selectedYear ?? currentYear;
    const ytd = useMemo(
        () => summarizeBonusesYtd(visibleEvents, ytdYear, visibleMembers),
        [visibleEvents, ytdYear, visibleMembers],
    );
    const memberName = useCallback(
        (id: string) =>
            members.find((m) => m.id === id)?.display_name ?? "Member",
        [members],
    );

    const handleCelebrationDone = useCallback(() => setCelebration(null), []);

    const openNew = () => {
        setEditingEvent(null);
        setIsFormOpen(true);
    };

    const openEdit = (event: BonusEvent) => {
        setEditingEvent(event);
        setIsFormOpen(true);
    };

    const handleSaved = (info: BonusSavedInfo) => {
        if (!info.created) return;
        setCelebration({
            id: `${info.event.id}-${Date.now()}`,
            net: info.event.net,
        });
    };

    const handleConfirmDelete = async () => {
        if (!deletingEvent) return;
        await financeService.deleteBonusEvent(deletingEvent.id);
        feedback.routine("delete");
        setDeletingEvent(null);
    };

    if (isLoading && !bonusData) {
        return (
            <div
                className={`space-y-4 ${className}`}
                data-testid="bonus-log-loading"
            >
                <Card>
                    <div aria-hidden="true">
                        <Skeleton className="h-9 w-40 max-w-full" />
                        <Skeleton className="mt-2 h-4 w-24" />
                        <Skeleton className="mt-5 h-4 w-full rounded-full" />
                    </div>
                </Card>
                <Card padding="none" className="px-3.5 py-1">
                    <SkeletonListRow />
                    <SkeletonListRow />
                </Card>
            </div>
        );
    }

    if (bonusError && !bonusData) {
        return (
            <div className={`space-y-4 ${className}`}>
                <QueryErrorAlert
                    error={bonusErrorObj}
                    onRetry={() => void refetchBonus()}
                />
            </div>
        );
    }

    if (!available) {
        return (
            <div className={`space-y-4 ${className}`}>
                <Alert variant="info" title="Not available">
                    Bonus log unavailable.
                </Alert>
                <BonusAllocationCollapsible defaultOpen={true} />
            </div>
        );
    }

    const avgCpfPct =
        ytd.household.gross > 0
            ? Math.round((ytd.household.cpf / ytd.household.gross) * 100)
            : 0;
    const recipients = ytd.members.filter((m) => m.count > 0);
    const split =
        perspective === "household" && recipients.length > 1
            ? recipients.map((m, i) => ({
                  ...m,
                  ...PERSON_TONES[i % PERSON_TONES.length],
              }))
            : [];
    // Looked up live, so the sheet follows edits and closes once emptied
    const openGroup = groups.find((g) => g.year === openYear);

    return (
        <div className={`space-y-4 ${className}`}>
            {bonusError && (
                <QueryErrorAlert
                    error={bonusErrorObj}
                    onRetry={() => void refetchBonus()}
                />
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-lg font-black font-display tracking-tight text-(--text-ink)">
                    Bonuses
                </h2>
                <Button
                    variant="primary"
                    leftIcon={<Plus className="h-4 w-4" strokeWidth={2.5} />}
                    onClick={openNew}
                    className="w-full min-h-11 sm:w-auto"
                >
                    Log Bonus
                </Button>
            </div>

            {visibleEvents.length === 0 ? (
                <EmptyStateCard
                    icon={<Sparkles className="h-5 w-5" />}
                    title="No Bonuses"
                    description="Log a bonus to track it."
                    action={
                        <Button variant="primary" size="sm" onClick={openNew}>
                            Log Bonus
                        </Button>
                    }
                />
            ) : (
                <>
                    <Card data-testid="bonus-hero">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                                <div className="text-(--text-ink)">
                                    <CurrencyText
                                        amount={ytd.household.net}
                                        size="hero"
                                    />
                                </div>
                                <p className="mt-0.5 text-sm font-bold text-(--text-muted)">
                                    {ytdYear} net
                                </p>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="min-h-11 shrink-0"
                                aria-haspopup="dialog"
                                rightIcon={<ChevronRight className="h-4 w-4" />}
                                onClick={() => setIsBreakdownOpen(true)}
                            >
                                Breakdown
                            </Button>
                        </div>
                        {split.length > 0 && (
                            <div className="mt-4">
                                <StackedBar
                                    size="md"
                                    ariaLabel="Net by person"
                                    segments={split.map((m) => ({
                                        id: m.memberId,
                                        label: m.name,
                                        value: m.net,
                                        tone: m.tone,
                                        // Names only: amounts stay private
                                        tooltip: m.name,
                                    }))}
                                />
                                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                                    {split.map((m) => (
                                        <li
                                            key={m.memberId}
                                            className="flex min-w-0 max-w-full items-start gap-1.5 text-xs font-bold"
                                        >
                                            <span
                                                aria-hidden="true"
                                                className={`mt-1 h-2 w-2 shrink-0 rounded-full ${m.dot}`}
                                            />
                                            <span className="min-w-0">
                                                <TruncatedText
                                                    text={m.name}
                                                    className="text-(--text-muted)"
                                                />
                                                <CurrencyText
                                                    amount={m.net}
                                                    className="block text-sm text-(--text-ink)"
                                                />
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </Card>

                    <Card padding="none" className="px-3.5">
                        <ul className="divide-y divide-(--border-subtle)">
                            {groups.map((group) => (
                                <li key={group.year}>
                                    <button
                                        type="button"
                                        aria-haspopup="dialog"
                                        onClick={() => setOpenYear(group.year)}
                                        className="flex min-h-14 w-full cursor-pointer items-center gap-3 text-left text-(--text-ink) transition-press active:scale-[0.99]"
                                    >
                                        <span className="shrink-0 text-sm font-black">
                                            {group.year}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate text-xs text-(--text-muted)">
                                            {group.totals.count}{" "}
                                            {group.totals.count === 1
                                                ? "bonus"
                                                : "bonuses"}
                                        </span>
                                        <span className="shrink-0">
                                            <CurrencyText
                                                amount={group.totals.net}
                                            />
                                        </span>
                                        <ChevronRight
                                            aria-hidden="true"
                                            className="h-4 w-4 shrink-0 text-(--text-muted)"
                                            strokeWidth={2.5}
                                        />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </Card>
                </>
            )}

            <DetailSheet
                isOpen={isBreakdownOpen && visibleEvents.length > 0}
                onClose={() => setIsBreakdownOpen(false)}
                title="Breakdown"
                subtitle={`${ytdYear} YTD`}
            >
                <div className="space-y-3" data-testid="bonus-ytd-table">
                    {years.length > 1 && (
                        <Select
                            aria-label="Year"
                            id="bonus-ytd-year"
                            sizeVariant="sm"
                            containerClassName="w-28"
                            value={String(ytdYear)}
                            onValueChange={(v) => setSelectedYear(Number(v))}
                            options={years.map((y) => ({
                                value: String(y),
                                label: String(y),
                            }))}
                        />
                    )}
                    <DetailRows
                        rows={[
                            {
                                label: "Bonuses",
                                value: ytd.household.count,
                            },
                            {
                                label: "Gross",
                                value: (
                                    <CurrencyText
                                        amount={ytd.household.gross}
                                    />
                                ),
                            },
                            {
                                label: "CPF",
                                value: (
                                    <span className="flex items-center gap-2">
                                        <span className="text-xs text-(--text-muted)">
                                            {avgCpfPct}% avg
                                        </span>
                                        <CurrencyText
                                            amount={ytd.household.cpf}
                                        />
                                    </span>
                                ),
                            },
                            {
                                label: "Net",
                                value: (
                                    <CurrencyText amount={ytd.household.net} />
                                ),
                            },
                        ]}
                    />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                        By person
                    </h3>
                    <div className="divide-y divide-(--border-subtle) text-sm">
                        <div className="flex items-center gap-2 pb-1.5 text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                            <span className="min-w-0 flex-1">Name</span>
                            <span className="w-24 shrink-0 text-right">
                                Gross
                            </span>
                            <span className="hidden w-24 shrink-0 text-right sm:block">
                                CPF
                            </span>
                            <span className="w-24 shrink-0 text-right">
                                Net
                            </span>
                        </div>
                        {[
                            ...ytd.members.map((m) => ({
                                key: m.memberId,
                                name: m.name,
                                totals: m,
                                bold: false,
                            })),
                            ...(perspective === "household"
                                ? [
                                      {
                                          key: "household",
                                          name: "Household",
                                          totals: ytd.household,
                                          bold: true,
                                      },
                                  ]
                                : []),
                        ].map((row) => (
                            <div
                                key={row.key}
                                className={`flex items-center gap-2 py-1.5 ${row.bold ? "font-black" : "font-bold"} text-(--text-ink)`}
                            >
                                <div className="min-w-0 flex-1">
                                    <TruncatedText text={row.name} />
                                </div>
                                <span className="w-24 shrink-0 text-right font-mono-num">
                                    <CurrencyText
                                        formatted={formatSGD(
                                            row.totals.gross,
                                        )}
                                    />
                                </span>
                                <span className="hidden w-24 shrink-0 text-right font-mono-num sm:block">
                                    <CurrencyText
                                        formatted={formatSGD(
                                            row.totals.cpf,
                                        )}
                                    />
                                </span>
                                <span className="w-24 shrink-0 text-right font-mono-num">
                                    <CurrencyText
                                        formatted={formatSGD(
                                            row.totals.net,
                                        )}
                                    />
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </DetailSheet>

            <DetailSheet
                isOpen={Boolean(openGroup)}
                onClose={() => setOpenYear(null)}
                title={String(openGroup?.year ?? "Bonuses")}
            >
                {openGroup && (
                    <div className="space-y-3">
                        <DetailRows
                            rows={(
                                [
                                    ["Gross", openGroup.totals.gross],
                                    ["CPF", openGroup.totals.cpf],
                                    ["Net", openGroup.totals.net],
                                ] as const
                            ).map(([label, amount]) => ({
                                label,
                                value: <CurrencyText amount={amount} />,
                            }))}
                        />
                        <div className="divide-y divide-(--border-subtle)">
                            <AnimatePresence initial={false}>
                                {openGroup.events.map((event) => (
                                    <BonusRow
                                        key={event.id}
                                        event={event}
                                        recipientName={memberName(
                                            event.recipient_id,
                                        )}
                                        onEdit={openEdit}
                                        onDelete={setDeletingEvent}
                                    />
                                ))}
                            </AnimatePresence>
                        </div>
                    </div>
                )}
            </DetailSheet>

            <BonusFormModal
                isOpen={isFormOpen}
                onClose={() => setIsFormOpen(false)}
                members={members}
                baseProfiles={profiles}
                defaultRecipientId={activeMember?.id ?? currentMember?.id}
                editingEvent={editingEvent}
                canSaveDefault={available}
                onSaved={handleSaved}
            />

            <ConfirmModal
                isOpen={Boolean(deletingEvent)}
                onClose={() => setDeletingEvent(null)}
                onConfirm={handleConfirmDelete}
                title="Delete Bonus?"
                variant="danger"
                confirmLabel="Delete"
            >
                {deletingEvent && (
                    <p className="text-sm text-(--text-ink)">
                        <CurrencyText amount={deletingEvent.gross} />{" "}
                        {BONUS_TYPE_LABELS[deletingEvent.type]} for{" "}
                        {memberName(deletingEvent.recipient_id)}.
                    </p>
                )}
            </ConfirmModal>

            <BonusCelebration
                celebration={celebration}
                onDone={handleCelebrationDone}
            />
        </div>
    );
}

export default BonusLogPanel;
