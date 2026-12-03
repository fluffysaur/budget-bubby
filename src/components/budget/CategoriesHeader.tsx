/**
 * CategoriesHeader
 * Heading for the spendable categories list: bold spent amount and muted
 * allocation. The summary card above carries the spent / cap meter.
 */

import { CurrencyText } from "../ui/CurrencyText";

export interface CategoriesHeaderProps {
    allocated: number;
    spent: number;
}

export function CategoriesHeader({ allocated, spent }: CategoriesHeaderProps) {
    return (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-(--text-ink)">
                Categories
            </h2>
            <p className="min-w-0 text-sm wrap-break-word">
                <span className="font-black font-display text-(--text-ink)">
                    <CurrencyText amount={spent} />
                </span>
                <span className="text-(--text-muted)">
                    {" / "}
                    <CurrencyText amount={allocated} />
                </span>
            </p>
        </div>
    );
}

export default CategoriesHeader;
