/** A due date as a ticket stub: big day over a short month. */

import { Repeat } from "lucide-react";
import { MONTH_NAMES_SHORT } from "../../lib/dateUtils";

export interface DateStubProps {
    /** 'YYYY-MM-DD', or null for an item without a set due date. */
    date: string | null;
    /** Only the month is known, e.g. a yearly item without a due day. */
    hideDay?: boolean;
    className?: string;
}

export function DateStub({
    date,
    hideDay = false,
    className = "",
}: DateStubProps) {
    const [, month, day] = (date ?? "").split("-").map(Number);
    return (
        <span
            className={`flex w-14 shrink-0 flex-col items-center justify-center py-1.5 leading-none ${className}`}
        >
            {date && hideDay ? (
                <span className="font-display text-lg font-bold">
                    {MONTH_NAMES_SHORT[month - 1]}
                </span>
            ) : date ? (
                <>
                    <span className="font-display text-xl font-bold">
                        {day}
                    </span>
                    <span className="mt-0.5 text-xs font-semibold">
                        {MONTH_NAMES_SHORT[month - 1]}
                    </span>
                </>
            ) : (
                <Repeat
                    className="h-5 w-5"
                    strokeWidth={2.5}
                    aria-hidden="true"
                />
            )}
        </span>
    );
}

export default DateStub;
