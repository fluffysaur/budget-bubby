import { ModalFooter, useModalRequestClose } from "../../ui/AnimatedModal";
import { Button } from "../../ui/Button";
import { formatSGD } from "../../../lib/currency";
import type { BulkSummary } from "../../../lib/bulkAddRows";

interface BulkAddFooterBarProps {
    summary: BulkSummary;
    isSubmitting: boolean;
    isDesktop: boolean;
    onClose: () => void;
    onSave: () => void;
}

/**
 * Cancel (asks first when rows have content) and Add. Desktop shows the
 * total beside "Add 3 expenses"; the phone fits both in one button.
 */
export function BulkAddFooterBar({
    summary,
    isSubmitting,
    isDesktop,
    onClose,
    onSave,
}: BulkAddFooterBarProps) {
    const requestClose = useModalRequestClose(onClose);
    const nothingToSave = summary.count === 0 && summary.invalidCount === 0;
    const hasRows = summary.count > 0;
    const total = formatSGD(summary.totalSGD);
    const noun = summary.count === 1 ? "expense" : "expenses";

    return (
        <ModalFooter className="gap-2">
            <Button
                variant="ghost"
                size="md"
                className="min-h-11 sm:mr-auto"
                disabled={isSubmitting}
                onClick={requestClose}
            >
                Cancel
            </Button>
            {isDesktop && hasRows && (
                <p className="text-sm text-(--text-muted)">
                    Total{" "}
                    <span className="font-mono-num font-black text-(--text-ink)">
                        {total}
                    </span>
                </p>
            )}
            <Button
                variant="primary"
                size="md"
                className="min-h-11 flex-1 sm:flex-none"
                aria-label={
                    hasRows ? `Add ${summary.count} for ${total}` : undefined
                }
                isLoading={isSubmitting}
                disabled={nothingToSave || isSubmitting}
                onClick={onSave}
            >
                {!hasRows ? (
                    "Add"
                ) : isDesktop ? (
                    `Add ${summary.count} ${noun}`
                ) : (
                    <span className="flex items-center gap-2">
                        <span>Add {summary.count}</span>
                        <span className="font-mono-num opacity-80">
                            {total}
                        </span>
                    </span>
                )}
            </Button>
        </ModalFooter>
    );
}
