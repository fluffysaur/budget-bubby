import type {
    BulkAction,
    BulkRow,
    RateOverrides,
} from "../../../lib/bulkAddRows";
import type { Category, SavingsGoal } from "../../../types/finance";
import type { RegisterRef } from "./RowInputs";

/** Props every row view (phone card, phone line, desktop row) shares. */
export interface BulkRowViewProps {
    row: BulkRow;
    /** Position in display order, 0-based: labels read "Row 1", "Row 2". */
    index: number;
    categories: Category[];
    goals: SavingsGoal[];
    rateOverrides: RateOverrides;
    showErrors: boolean;
    dispatch: React.Dispatch<BulkAction>;
    registerRef: RegisterRef;
    onEnter: (rowId: string, field: "amount" | "item") => void;
    disabled?: boolean;
}
