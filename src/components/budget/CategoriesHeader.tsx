/**
 * CategoriesHeader
 * Heading for one group of budget rows: name and the group's monthly total.
 */

import { CurrencyText } from "../ui/CurrencyText";
import { formatSGDEstimate } from "../../lib/currency";

export interface CategoriesHeaderProps {
    title: string;
    allocated: number;
}

export function CategoriesHeader({ title, allocated }: CategoriesHeaderProps) {
    return (
        <div className="flex items-baseline justify-between gap-3">
            <h2 className="min-w-0 flex-1 text-base sm:text-lg font-bold tracking-tight text-(--text-ink)">
                {title}
            </h2>
            <p className="shrink-0 text-sm font-bold text-(--text-muted)">
                <CurrencyText formatted={formatSGDEstimate(allocated)} />
            </p>
        </div>
    );
}

export default CategoriesHeader;
