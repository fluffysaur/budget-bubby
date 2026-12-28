/**
 * SetAsideSection Component
 * The month's set-aside items as a two-column grid of tiles under a heading
 * with a "1 of 4" / "All done" badge. Always open.
 */

import { PiggyBank } from "lucide-react";
import type { SetAsideItem } from "../../lib/setAside";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { SetAsideTile } from "./SetAsideTile";

export interface SetAsideSectionProps {
    items: SetAsideItem[];
    ownerName?: string;
    onSelect: (item: SetAsideItem) => void;
    /** Opens the budget editor from the empty state. */
    onAdd: () => void;
}

export function SetAsideSection({
    items,
    ownerName,
    onSelect,
    onAdd,
}: SetAsideSectionProps) {
    const doneCount = items.filter((i) => i.isDone).length;
    const allDone = doneCount === items.length;

    return (
        <section className="min-w-0 space-y-3" data-testid="set-aside-section">
            <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 flex-1 text-base font-bold tracking-tight text-(--text-ink) sm:text-lg">
                    Set aside
                </h2>
                {items.length > 0 && (
                    <Badge
                        variant={allDone ? "ok" : "slate"}
                        size="sm"
                        className="shrink-0"
                    >
                        {allDone
                            ? "All done"
                            : `${doneCount} of ${items.length}`}
                    </Badge>
                )}
            </div>
            {items.length === 0 ? (
                <EmptyStateCard
                    icon={<PiggyBank className="h-6 w-6" />}
                    title="Nothing Yet"
                    description="Add an amount to set aside each month."
                    action={
                        <Button variant="primary" size="sm" onClick={onAdd}>
                            Add
                        </Button>
                    }
                />
            ) : (
                <ul className="grid grid-cols-2 gap-3">
                    {items.map((item) => (
                        <li key={item.categoryId} className="flex min-w-0">
                            <SetAsideTile
                                item={item}
                                ownerName={ownerName}
                                onClick={() => onSelect(item)}
                            />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export default SetAsideSection;
