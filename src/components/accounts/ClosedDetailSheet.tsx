/** A closed account or card: its history, read only, and Reopen. */

import type { ReactNode } from "react";
import { formatDisplayDate } from "../../lib/dateUtils";
import { feedback } from "../../lib/delight/feedback";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { DetailRows, DetailSheet } from "../ui/DetailSheet";

export interface ClosedDetailSheetProps {
    name: string;
    /** 'YYYY-MM-DD' */
    closedOn?: string | null;
    rows: { id: string; label: string; value: ReactNode }[];
    onClose: () => void;
    onReopen: () => Promise<unknown>;
    isReopening: boolean;
    reopenFailed: boolean;
    /** Extra actions beside Reopen. */
    actions?: ReactNode;
}

export function ClosedDetailSheet({
    name,
    closedOn,
    rows,
    onClose,
    onReopen,
    isReopening,
    reopenFailed,
    actions,
}: ClosedDetailSheetProps) {
    const handleReopen = async () => {
        try {
            await onReopen();
            feedback.routine("save");
            onClose();
        } catch {
            // Shown in the sheet
        }
    };

    return (
        <DetailSheet
            isOpen
            onClose={onClose}
            title={name}
            subtitle={
                closedOn ? `Closed ${formatDisplayDate(closedOn)}` : "Closed"
            }
            data-testid="closed-detail"
            footer={
                <>
                    {actions}
                    <Button
                        variant="secondary"
                        size="lg"
                        className="flex-1"
                        data-feel="press"
                        onClick={() => void handleReopen()}
                        isLoading={isReopening}
                    >
                        Reopen
                    </Button>
                </>
            }
        >
            {reopenFailed && (
                <Alert variant="danger" title="Couldn't reopen it">
                    Nothing changed. Try again.
                </Alert>
            )}
            {rows.length > 0 ? (
                <DetailRows rows={rows} />
            ) : (
                <p className="text-sm text-(--text-muted)">No history.</p>
            )}
        </DetailSheet>
    );
}

export default ClosedDetailSheet;
