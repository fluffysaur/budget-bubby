import { Trash2 } from "lucide-react";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../../ui/AnimatedModal";
import { Button } from "../../ui/Button";
import { formatRowAmount } from "../../../lib/bulkAddRows";
import type {
    BulkAction,
    BulkRow,
    RateOverrides,
} from "../../../lib/bulkAddRows";
import type { Category, SavingsGoal } from "../../../types/finance";
import { RowCategoryIcon } from "./RowCategoryIcon";
import { RowDetails } from "./RowDetails";

interface RowDetailsSheetProps {
    /** The row whose details are open; null when closed. */
    row: BulkRow | null;
    index: number;
    categories: Category[];
    goals: SavingsGoal[];
    rateOverrides: RateOverrides;
    dispatch: React.Dispatch<BulkAction>;
    onRemove: (rowId: string) => void;
    onClose: () => void;
}

/** Phone: a row's time, split, currency and tags in a bottom sheet. */
export function RowDetailsSheet({
    row,
    index,
    categories,
    goals,
    rateOverrides,
    dispatch,
    onRemove,
    onClose,
}: RowDetailsSheetProps) {
    return (
        <AnimatedModal
            isOpen={row !== null}
            onClose={onClose}
            maxWidth="max-w-md"
            isDrawerOnMobile
            isDirty={false}
            ariaLabel={`Details for row ${index + 1}`}
        >
            {row && (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <ModalHeader
                        title={row.item.trim() || "Expense"}
                        subtitle={formatRowAmount(row) || undefined}
                        icon={
                            <RowCategoryIcon
                                row={row}
                                categories={categories}
                                goals={goals}
                                bare
                            />
                        }
                        iconBgColor="bg-(--bg-card)"
                        onClose={onClose}
                    />
                    <ModalBody>
                        <RowDetails
                            row={row}
                            index={index}
                            rateOverrides={rateOverrides}
                            dispatch={dispatch}
                        />
                    </ModalBody>
                    <ModalFooter className="justify-between">
                        <Button
                            variant="ghost"
                            size="md"
                            className="min-h-11 text-(--accent-coral)!"
                            leftIcon={
                                <Trash2 className="h-4 w-4" strokeWidth={2.5} />
                            }
                            onClick={() => onRemove(row.id)}
                        >
                            Remove row
                        </Button>
                        <Button
                            variant="primary"
                            size="md"
                            className="min-h-11 flex-1"
                            onClick={onClose}
                        >
                            Done
                        </Button>
                    </ModalFooter>
                </div>
            )}
        </AnimatedModal>
    );
}
