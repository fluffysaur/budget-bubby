import { CalendarDays } from "lucide-react";
import { DateButton } from "../../ui/DateButton";
import { dayGroupLabel } from "../../../lib/bulkAddRows";

interface DayGroupHeadingProps {
    date: string;
    today: string;
    onMove: (to: string) => void;
    /** Desktop only: the group's valid total, e.g. "S$14.85". */
    subtotal?: string;
    disabled?: boolean;
}

/** A day group's heading. Tap it to move the whole group to another day. */
export function DayGroupHeading({
    date,
    today,
    onMove,
    subtotal,
    disabled,
}: DayGroupHeadingProps) {
    const label = dayGroupLabel(date, today);
    return (
        <div className="flex items-center justify-between gap-3">
            <DateButton
                value={date}
                max={today}
                onChange={onMove}
                disabled={disabled}
                aria-label={`${label}: change day`}
                className="-ml-1 flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-sm font-semibold text-(--text-ink) hover:bg-(--bg-cream) focus:outline-none focus-visible:ring-2 focus-visible:ring-(--pastel-lilac) disabled:opacity-50"
            >
                <span className="truncate">{label}</span>
                <CalendarDays
                    className="h-3.5 w-3.5 shrink-0 text-(--text-muted)"
                    strokeWidth={2.5}
                />
            </DateButton>
            {subtotal && (
                <span className="shrink-0 font-num text-sm font-semibold text-(--text-muted)">
                    {subtotal}
                </span>
            )}
        </div>
    );
}
