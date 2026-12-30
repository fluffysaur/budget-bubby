/**
 * RenewalStrip: annual renewals over four months from this one, a dot each.
 * It reads the same year outlay as RenewalCalendar, which it opens. Extra
 * rows passed as children share its card.
 */

import { useMemo, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import {
    getSingaporeDate,
    MONTH_NAMES_FULL,
    MONTH_NAMES_SHORT,
} from "../../lib/dateUtils";
import { buildYearOutlay } from "../../lib/recurringItems";
import type { RecurringItem, SavingsGoal } from "../../types/finance";
import { Card } from "../ui/Card";

const MONTHS_SHOWN = 4;
/** Most marks a column holds at 360px, counting the "+N". */
const MAX_DOTS = 4;

export interface RenewalStripProps {
    recurringItems: RecurringItem[];
    goals?: Pick<SavingsGoal, "id" | "target_date">[];
    /** Overrides "today" (Singapore time). */
    referenceDate?: Date;
    onOpen: () => void;
    children?: ReactNode;
}

export function RenewalStrip({
    recurringItems,
    goals,
    referenceDate,
    onOpen,
    children,
}: RenewalStripProps) {
    const today = useMemo(
        () => referenceDate ?? getSingaporeDate(),
        [referenceDate],
    );

    const columns = useMemo(() => {
        const goalsById = new Map(goals?.map((g) => [g.id, g]));
        const outlay = (year: number) =>
            buildYearOutlay(recurringItems, year, goalsById);
        const thisYear = outlay(today.getFullYear());
        const nextYear = outlay(today.getFullYear() + 1);
        return Array.from({ length: MONTHS_SHOWN }, (_, i) => {
            const index = today.getMonth() + i;
            const source = index < 12 ? thisYear : nextYear;
            return {
                year: today.getFullYear() + Math.floor(index / 12),
                month: (index % 12) + 1,
                items: source[index % 12].annualItems,
            };
        });
    }, [recurringItems, goals, today]);

    return (
        <Card padding="none" className="px-3.5">
            <div className="divide-y divide-(--border-subtle)">
                <div className="relative py-3">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-sm font-bold text-(--text-ink)">
                            Renewals
                        </h2>
                        <ChevronRight
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-(--text-muted)"
                            strokeWidth={2.5}
                        />
                    </div>
                    <ul
                        aria-label="Renewals by month"
                        className="mt-2 grid grid-cols-4 gap-1 text-center"
                    >
                        {columns.map(({ year, month, items }, i) => {
                            const shown =
                                items.length > MAX_DOTS
                                    ? MAX_DOTS - 1
                                    : items.length;
                            const count =
                                items.length === 0
                                    ? "no renewals"
                                    : `${items.length} ${items.length === 1 ? "renewal" : "renewals"}, ${items.map((item) => item.name).join(", ")}`;
                            return (
                                <li key={`${year}-${month}`}>
                                    <span
                                        aria-hidden="true"
                                        className={`block text-xs uppercase tracking-wider ${
                                            i === 0
                                                ? "font-black text-(--text-ink) underline underline-offset-4"
                                                : "font-bold text-(--text-muted)"
                                        }`}
                                    >
                                        {MONTH_NAMES_SHORT[month - 1]}
                                    </span>
                                    <span
                                        aria-hidden="true"
                                        className="mt-2 flex h-4 items-center justify-center gap-1"
                                    >
                                        {items.slice(0, shown).map((item) => (
                                            <span
                                                key={item.id}
                                                data-testid="renewal-dot"
                                                className="h-2 w-2 shrink-0 rounded-full bg-(--text-ink)"
                                            />
                                        ))}
                                        {items.length === 0 && (
                                            <span className="text-xs text-(--text-faint)">
                                                -
                                            </span>
                                        )}
                                        {items.length > shown && (
                                            <span className="font-mono-num text-xs font-bold text-(--text-ink)">
                                                +{items.length - shown}
                                            </span>
                                        )}
                                    </span>
                                    <span className="sr-only">
                                        {`${MONTH_NAMES_FULL[month - 1]} ${year}: ${count}`}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                    {/* Covers the strip, so the list stays readable apart */}
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-label="Renewal calendar"
                        onClick={onOpen}
                        className="absolute inset-0 cursor-pointer rounded-xl transition-press active:scale-[0.99]"
                    />
                </div>
                {children}
            </div>
        </Card>
    );
}

export default RenewalStrip;
