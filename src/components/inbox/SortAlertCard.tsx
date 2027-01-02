/**
 * A slim bar with the number of captures to sort, on Expenses until the Inbox
 * is empty (no dismiss). Home has a notification for them. It keeps its own gap (`className`) so the page doesn't jump as it opens and closes.
 */

import { AnimatePresence, m } from "motion/react";
import { formatBadgeCount } from "../../hooks/useInboxBadge";
import { useSortSummary } from "../../hooks/finance/sharedHalves";
import { emitAppEvent } from "../../lib/appEvents";
import { collapse } from "../../lib/motion";
import { Button } from "../ui/Button";

export function SortAlertCard({
    className = "pt-4 pb-1",
}: {
    className?: string;
}) {
    const { data } = useSortSummary();
    const count = data?.available ? data.pendingCount : 0;

    return (
        <AnimatePresence initial={false}>
            {count > 0 && (
                <m.div key="sort-alert" {...collapse}>
                    <div className={className}>
                        <div
                            role="group"
                            aria-label={`${count} to sort`}
                            data-testid="sort-alert"
                            className="flex items-center gap-2.5 rounded-[22px] border border-(--border-slab) bg-(--wash-food) p-1.5 pl-3 text-(--text-ink) shadow-slab"
                        >
                            <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-(--pastel-butter) px-1.5 text-sm font-bold tabular-nums text-(--text-on-pastel)">
                                {formatBadgeCount(count)}
                            </span>
                            <h2 className="min-w-0 flex-1 font-display text-sm font-bold">
                                To sort
                            </h2>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="shrink-0"
                                onClick={() => emitAppEvent("inbox:open", {})}
                            >
                                Sort
                            </Button>
                        </div>
                    </div>
                </m.div>
            )}
        </AnimatePresence>
    );
}

export default SortAlertCard;
