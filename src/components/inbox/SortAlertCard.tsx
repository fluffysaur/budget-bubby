/**
 * Spend: a bold card with the number of captures to sort. Shown above the
 * tabs on Expenses and Budget until the Inbox is empty (no dismiss). It keeps
 * its own top gap so the page doesn't jump as it opens and closes.
 */

import { AnimatePresence, m } from "motion/react";
import { formatBadgeCount } from "../../hooks/useInboxBadge";
import { useInboxSummary } from "../../hooks/finance/inbox";
import { emitAppEvent } from "../../lib/appEvents";
import { collapse } from "../../lib/motion";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

export function SortAlertCard() {
    const { data } = useInboxSummary();
    const count = data?.available ? data.pendingCount : 0;

    return (
        <AnimatePresence initial={false}>
            {count > 0 && (
                <m.div key="sort-alert" {...collapse}>
                    <div className="pt-5 pb-1">
                        <Card
                            variant="butter-bold"
                            elevation="sm"
                            padding="none"
                            role="group"
                            aria-label={`${count} to sort`}
                            data-testid="sort-alert"
                            className="flex items-center gap-3 p-3.5"
                        >
                            <span className="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--pastel-coral-light) px-1.5 font-display text-lg font-black text-(--text-ink)">
                                {formatBadgeCount(count)}
                            </span>
                            <h2 className="min-w-0 flex-1 font-display text-base font-extrabold">
                                To sort
                            </h2>
                            <Button
                                variant="secondary"
                                size="md"
                                className="min-h-11 shrink-0"
                                onClick={() => emitAppEvent("inbox:open", {})}
                            >
                                Sort
                            </Button>
                        </Card>
                    </div>
                </m.div>
            )}
        </AnimatePresence>
    );
}

export default SortAlertCard;
