/**
 * DeleteAccountModal Component
 * Prompts for destructive confirmation before deleting an account and cascading its balance snapshots.
 */

import { useState } from "react";
import type { Account } from "../../types/finance";
import { useDeleteAccountMutation } from "../../hooks/finance/accounts";
import { ConfirmModal } from "../ui/ConfirmModal";
import { Alert } from "../ui/Alert";
import { feedback } from "../../lib/delight/feedback";

export interface DeleteAccountModalProps {
    isOpen: boolean;
    onClose: () => void;
    account: Account | null;
    onAccountDeleted?: (accountId: string) => void;
    /** Offers closing, which keeps the history. Omit if it can't be closed. */
    onCloseInstead?: (account: Account) => void;
}

export function DeleteAccountModal({
    isOpen,
    onClose,
    account,
    onAccountDeleted,
    onCloseInstead,
}: DeleteAccountModalProps) {
    const deleteAccountMutation = useDeleteAccountMutation();
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!isOpen || !account) return null;

    const handleDelete = async () => {
        try {
            setIsDeleting(true);
            setError(null);
            await deleteAccountMutation.mutateAsync(account.id);
            feedback.routine("delete");
            onAccountDeleted?.(account.id);
            onClose();
        } catch (err: unknown) {
            setError(
                err instanceof Error ? err.message : "Failed to delete account",
            );
            setIsDeleting(false);
        }
    };

    return (
        <ConfirmModal
            isOpen={isOpen}
            onClose={onClose}
            onConfirm={handleDelete}
            title="Delete Account?"
            subtitle={account.name}
            confirmLabel="Delete"
            cancelLabel={onCloseInstead ? "Close Instead" : "Keep Account"}
            onCancel={onCloseInstead && (() => onCloseInstead(account))}
            variant="danger"
            isLoading={isDeleting}
            errorMessage={error}
        >
            <Alert variant="danger" title="Past net worth will change">
                This removes its whole history.
                {onCloseInstead && " If you closed it at the bank, use Close."}
            </Alert>
        </ConfirmModal>
    );
}

export default DeleteAccountModal;
