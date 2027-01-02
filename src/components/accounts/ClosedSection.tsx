/** The folded "Closed (n)" list under the accounts and the cards. */

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { formatDisplayDate } from "../../lib/dateUtils";
import { collapse } from "../../lib/motion";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { TruncatedText } from "../ui/TruncatedText";
import { ClosedStamp } from "./ClosedStamp";

export interface ClosedItem {
    id: string;
    name: string;
    /** 'YYYY-MM-DD' */
    closedOn?: string | null;
    icon: ReactNode;
}

export function ClosedSection({
    items,
    onOpen,
}: {
    items: ClosedItem[];
    onOpen: (id: string) => void;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const listId = useId();
    if (items.length === 0) return null;

    return (
        <section data-testid="closed-section">
            <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                aria-expanded={isOpen}
                aria-controls={listId}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-1 text-sm font-semibold text-(--text-muted) transition-press active:scale-[0.99]"
            >
                Closed
                <Badge variant="slate" size="sm">
                    {items.length}
                </Badge>
                <ChevronDown
                    aria-hidden="true"
                    className={`ml-auto h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
                    strokeWidth={2.5}
                />
            </button>
            <div id={listId}>
                <AnimatePresence initial={false}>
                    {isOpen && (
                        <m.div {...collapse}>
                            <Card
                                padding="none"
                                className="divide-y divide-(--border-subtle) px-3.5"
                            >
                                {items.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => onOpen(item.id)}
                                        className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-2 text-left transition-press active:scale-[0.99]"
                                    >
                                        <span className="flex w-7 shrink-0 justify-center opacity-70">
                                            {item.icon}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <TruncatedText
                                                text={item.name}
                                                clickThrough
                                                className="text-sm font-semibold text-(--text-muted)"
                                            />
                                            {item.closedOn && (
                                                <span className="block text-xs text-(--text-muted)">
                                                    {formatDisplayDate(
                                                        item.closedOn,
                                                    )}
                                                </span>
                                            )}
                                        </span>
                                        <ClosedStamp />
                                    </button>
                                ))}
                            </Card>
                        </m.div>
                    )}
                </AnimatePresence>
            </div>
        </section>
    );
}

export default ClosedSection;
