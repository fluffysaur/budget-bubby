/**
 * SetAsideSection Component
 * The month's set-aside items as a two-column grid of tiles with a "1 of 4" /
 * "All done" badge. Always open. With `byPerson`, each member's tiles sit
 * under their name with their own badge.
 */

import { PiggyBank } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import type { SetAsideGroup, SetAsideItem } from "../../lib/setAside";
import { collapse } from "../../lib/motion";
import type { HouseholdMember } from "../../types/finance";
import { AvatarDot } from "../ui/AvatarDot";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { SetAsideTile } from "./SetAsideTile";
import { StickerIcon } from "../ui/stickers/StickerIcon";

export interface SetAsideSectionProps {
    groups: SetAsideGroup[];
    members: readonly HouseholdMember[];
    /** Combined view: head each group with its owner. */
    byPerson?: boolean;
    onSelect: (item: SetAsideItem, ownerId: string) => void;
    /** Opens the budget editor from the empty state. */
    onAdd?: () => void;
}

function CountBadge({ items }: { items: SetAsideItem[] }) {
    const doneCount = items.filter((i) => i.isDone).length;
    const allDone = doneCount === items.length;
    return (
        <Badge
            variant={allDone ? "ok" : "slate"}
            size="sm"
            className="shrink-0"
        >
            {allDone ? "All done" : `${doneCount} of ${items.length}`}
        </Badge>
    );
}

export function SetAsideSection({
    groups,
    members,
    byPerson = false,
    onSelect,
    onAdd,
}: SetAsideSectionProps) {
    return (
        <section className="min-w-0 space-y-3" data-testid="set-aside-section">
            <div className="flex items-center justify-between gap-3">
                <h2 className="section-title min-w-0 flex-1">Set aside</h2>
                {!byPerson && groups.length > 0 && (
                    <CountBadge items={groups[0].items} />
                )}
            </div>
            {groups.length === 0 ? (
                <EmptyStateCard
                    illustration={
                        <StickerIcon icon={PiggyBank} className="h-14 w-14" />
                    }
                    title="Nothing Yet"
                    description="Add an amount to set aside each month."
                    action={
                        onAdd && (
                            <Button variant="primary" size="sm" onClick={onAdd}>
                                Add
                            </Button>
                        )
                    }
                />
            ) : (
                <div>
                    <AnimatePresence initial={false}>
                        {groups.map(({ ownerId, items }) => {
                            const member = members.find(
                                (p) => p.id === ownerId,
                            );
                            const name = member?.display_name;
                            return (
                                <m.div
                                    key={ownerId}
                                    data-testid={`set-aside-group-${ownerId}`}
                                    className="not-first:pt-4"
                                    {...collapse}
                                >
                                    {byPerson && (
                                        <div className="mb-2 flex items-center gap-2">
                                            <AvatarDot
                                                member={member}
                                                members={members}
                                                size="sm"
                                                decorative
                                            />
                                            <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-(--text-ink)">
                                                {name ?? "Personal"}
                                            </h3>
                                            <CountBadge items={items} />
                                        </div>
                                    )}
                                    <ul className="grid grid-cols-2 gap-3">
                                        {items.map((item) => (
                                            <li
                                                key={item.categoryId}
                                                className="flex min-w-0"
                                            >
                                                <SetAsideTile
                                                    item={item}
                                                    ownerName={name}
                                                    onClick={() =>
                                                        onSelect(item, ownerId)
                                                    }
                                                />
                                            </li>
                                        ))}
                                    </ul>
                                </m.div>
                            );
                        })}
                    </AnimatePresence>
                </div>
            )}
        </section>
    );
}

export default SetAsideSection;
