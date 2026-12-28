/**
 * One account's balance snapshots, newest first, with inline edit and
 * delete. Lives in the History tab of the single-account UpdateBalanceModal.
 */

import { useState } from "react";
import { History, Pencil, Trash2 } from "lucide-react";
import type { AccountSnapshot } from "../../types/finance";
import {
    useDeleteAccountSnapshotMutation,
    useUpdateAccountSnapshotMutation,
} from "../../hooks/finance/accounts";
import { formatDisplayDate, getTodayDateString } from "../../lib/dateUtils";
import { feedback } from "../../lib/delight/feedback";
import { snapshotEditSchema } from "../../lib/schemas/accounts";
import { useFieldErrors } from "../../hooks/useFieldErrors";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { CurrencyInput } from "../ui/CurrencyInput";
import { CurrencyText } from "../ui/CurrencyText";
import { DeltaBadge } from "../ui/DeltaBadge";
import { Input } from "../ui/Input";

interface SnapshotHistoryListProps {
    accountName: string;
    /** Newest first. */
    snapshots: AccountSnapshot[];
    isLoading?: boolean;
}

const INLINE_FIELDS = ["date", "balance"] as const;

export function SnapshotHistoryList({
    accountName,
    snapshots,
    isLoading,
}: SnapshotHistoryListProps) {
    const updateSnapshot = useUpdateAccountSnapshotMutation();
    const deleteSnapshot = useDeleteAccountSnapshotMutation();

    const [editingId, setEditingId] = useState<string | null>(null);
    const [draftDate, setDraftDate] = useState("");
    const [draftBalance, setDraftBalance] = useState("");
    const [error, setError] = useState<string | null>(null);
    const fieldErrors = useFieldErrors(INLINE_FIELDS);
    const { errors, clear: clearErrors, reset: resetErrors } = fieldErrors;
    const [pendingDelete, setPendingDelete] = useState<AccountSnapshot | null>(
        null,
    );

    const canDelete = snapshots.length > 1;

    const startEdit = (snap: AccountSnapshot) => {
        setEditingId(snap.id);
        setDraftDate(snap.snapshot_date);
        setDraftBalance(snap.balance.toString());
        setError(null);
        resetErrors();
    };

    const handleSave = async (snap: AccountSnapshot) => {
        const parsed = snapshotEditSchema.safeParse({
            balance: draftBalance,
            date: draftDate,
        });
        if (!parsed.success) {
            fieldErrors.report(parsed.error);
            return;
        }
        resetErrors();
        const { balance } = parsed.data;
        try {
            setError(null);
            await updateSnapshot.mutateAsync({
                snapshotId: snap.id,
                updates: { balance, snapshot_date: draftDate },
            });
            feedback.routine("save");
            setEditingId(null);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Couldn't save");
        }
    };

    const handleDelete = async () => {
        if (!pendingDelete) return;
        await deleteSnapshot.mutateAsync(pendingDelete.id);
        feedback.routine("delete");
        setPendingDelete(null);
        setEditingId(null);
    };

    if (isLoading) {
        return (
            <div className="py-8 text-center text-xs text-(--text-muted)">
                Loading…
            </div>
        );
    }

    if (snapshots.length === 0) {
        return (
            <div className="space-y-2 py-8 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-(--border-ink) bg-(--bg-canvas) text-(--text-ink)">
                    <History className="h-5 w-5" strokeWidth={2.5} />
                </div>
                <p className="text-sm font-bold text-(--text-ink)">
                    No History
                </p>
                <p className="text-xs text-(--text-muted)">
                    Save a balance to start one.
                </p>
            </div>
        );
    }

    return (
        <>
            {(error ?? fieldErrors.formError) && (
                <Alert variant="danger">{error ?? fieldErrors.formError}</Alert>
            )}

            <ul className="-mx-4 -my-2 divide-y divide-(--border-subtle) sm:-mx-5">
                {snapshots.map((snap, index) => {
                    const older = snapshots[index + 1];
                    const diff = older ? snap.balance - older.balance : 0;
                    const isLatest = index === 0;

                    if (editingId === snap.id) {
                        const isSaving = updateSnapshot.isPending;
                        return (
                            <li
                                key={snap.id}
                                className="space-y-2 bg-(--pastel-lilac-light) px-4 py-2.5 sm:px-5"
                            >
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <Input
                                        type="date"
                                        aria-label="Snapshot date"
                                        sizeVariant="sm"
                                        max={getTodayDateString()}
                                        value={draftDate}
                                        onChange={(e) => {
                                            setDraftDate(e.target.value);
                                            clearErrors("date");
                                        }}
                                        error={errors.date}
                                    />
                                    <CurrencyInput
                                        aria-label="Snapshot balance"
                                        entry="cents"
                                        allowNegative
                                        sizeVariant="sm"
                                        value={draftBalance}
                                        onValueChange={(v) => {
                                            setDraftBalance(v);
                                            clearErrors("balance");
                                        }}
                                        error={errors.balance}
                                    />
                                </div>
                                <div className="flex items-center gap-2">
                                    {canDelete && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="mr-auto text-(--accent-coral)"
                                            onClick={() =>
                                                setPendingDelete(snap)
                                            }
                                            disabled={isSaving}
                                            leftIcon={
                                                <Trash2
                                                    className="h-3.5 w-3.5"
                                                    strokeWidth={2.5}
                                                />
                                            }
                                        >
                                            Delete
                                        </Button>
                                    )}
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="ml-auto"
                                        onClick={() => {
                                            setEditingId(null);
                                            setError(null);
                                            resetErrors();
                                        }}
                                        disabled={isSaving}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() => handleSave(snap)}
                                        isLoading={isSaving}
                                        disabled={isSaving}
                                    >
                                        Save
                                    </Button>
                                </div>
                            </li>
                        );
                    }

                    return (
                        <li
                            key={snap.id}
                            className="flex min-h-11 items-center gap-2 px-4 py-1.5 sm:px-5"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-(--text-ink) sm:text-sm">
                                    {formatDisplayDate(snap.snapshot_date)}
                                </p>
                                {older && Math.abs(diff) >= 0.01 && (
                                    <DeltaBadge
                                        className="mt-0.5"
                                        value={diff}
                                        goodWhen="up"
                                        display={
                                            <>
                                                {diff > 0 ? "+" : "-"}
                                                <CurrencyText
                                                    amount={Math.abs(diff)}
                                                />
                                            </>
                                        }
                                    />
                                )}
                            </div>
                            {isLatest && (
                                <Badge
                                    variant="mint"
                                    size="sm"
                                    className="shrink-0"
                                >
                                    Live
                                </Badge>
                            )}
                            <span className="shrink-0 text-xs font-bold text-(--text-ink) sm:text-sm">
                                <CurrencyText amount={snap.balance} />
                            </span>
                            <button
                                type="button"
                                aria-label={`Edit ${formatDisplayDate(snap.snapshot_date)}`}
                                onClick={() => startEdit(snap)}
                                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-(--text-muted) transition-colors hover:bg-(--bg-cream) hover:text-(--text-ink) focus:outline-none focus-visible:ring-2 focus-visible:ring-(--pastel-lilac)"
                            >
                                <Pencil className="h-4 w-4" strokeWidth={2.5} />
                            </button>
                        </li>
                    );
                })}
            </ul>

            <ConfirmModal
                isOpen={!!pendingDelete}
                onClose={() => setPendingDelete(null)}
                onConfirm={handleDelete}
                title="Delete Snapshot?"
                subtitle={
                    pendingDelete
                        ? `${accountName}, ${formatDisplayDate(pendingDelete.snapshot_date)}`
                        : undefined
                }
                isLoading={deleteSnapshot.isPending}
            />
        </>
    );
}
