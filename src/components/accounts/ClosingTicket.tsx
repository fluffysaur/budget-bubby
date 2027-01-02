/** The dashed ticket on a close sheet: what is closing, stamped CLOSED. */

import type { ReactNode } from "react";
import { ClosedStamp } from "./ClosedStamp";

export function ClosingTicket({
    icon,
    name,
    detail,
}: {
    icon: ReactNode;
    name: string;
    detail: ReactNode;
}) {
    return (
        <div
            data-testid="closing-ticket"
            className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-(--border-field) bg-(--pastel-pink-light) p-3 text-(--text-ink)"
        >
            <span className="flex shrink-0">{icon}</span>
            <div className="min-w-0 flex-1">
                <p className="line-clamp-2 wrap-break-word text-sm font-semibold">
                    {name}
                </p>
                <div className="text-xs font-medium text-(--text-muted)">
                    {detail}
                </div>
            </div>
            <ClosedStamp className="mr-1" />
        </div>
    );
}

export default ClosingTicket;
