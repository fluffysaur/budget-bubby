/**
 * ArchivedCategories: the folded "Archived (n)" list under Buffer in Edit
 * Budget. Restore brings a category back at 0%.
 */

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { getActiveArchive } from "../../lib/categoryArchives";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatShortMonth } from "../../lib/dateUtils";
import { collapse } from "../../lib/motion";
import type { Category } from "../../types/finance";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { StickerChip } from "../ui/stickers/StickerChip";
import { TruncatedText } from "../ui/TruncatedText";

export interface ArchivedCategoriesProps {
    categories: Category[];
    memberId: string;
    /** Left out when the plan belongs to someone else. */
    onRestore?: (category: Category) => void;
    isBusy?: boolean;
}

export function ArchivedCategories({
    categories,
    memberId,
    onRestore,
    isBusy = false,
}: ArchivedCategoriesProps) {
    const [isOpen, setIsOpen] = useState(false);
    if (categories.length === 0) return null;

    return (
        <div data-testid="archived-categories">
            <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setIsOpen((prev) => !prev)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-2 text-sm font-semibold text-(--text-muted) transition-colors hover:text-(--text-ink)"
            >
                Archived
                <Badge variant="slate" size="sm">
                    {categories.length}
                </Badge>
                <ChevronDown
                    aria-hidden="true"
                    className={`ml-auto h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
                    strokeWidth={2.5}
                />
            </button>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <m.div key="archived" {...collapse}>
                        <ul className="divide-y divide-(--border-subtle) rounded-[22px] border border-(--border-slab) bg-(--bg-card) shadow-slab">
                            {categories.map((category) => (
                                <li
                                    key={category.id}
                                    data-testid={`archived-row-${category.id}`}
                                    className="flex min-h-15 items-center gap-3 px-3 py-2"
                                >
                                    <StickerChip
                                        icon={getCategoryIconComponent(
                                            category.icon,
                                        )}
                                        tint={category.color}
                                        className="h-9 w-9"
                                        iconClassName="h-6 w-6"
                                    />
                                    <span className="min-w-0 flex-1">
                                        <TruncatedText
                                            text={category.name}
                                            className="text-sm font-semibold text-(--text-muted)"
                                        />
                                        <span className="block text-xs font-medium text-(--text-muted)">
                                            Since{" "}
                                            {formatShortMonth(
                                                getActiveArchive(
                                                    category,
                                                    memberId,
                                                )?.from_month ?? "",
                                            )}
                                        </span>
                                    </span>
                                    {onRestore && (
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            className="shrink-0"
                                            disabled={isBusy}
                                            aria-label={`Restore ${category.name}`}
                                            onClick={() => onRestore(category)}
                                        >
                                            Restore
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );
}
