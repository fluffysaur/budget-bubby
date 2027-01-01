/**
 * Every spending category on Home as a grid of tiles, two across on a phone
 * and more on wider screens. Tapping one opens its detail.
 */

import React from "react";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "../ui";
import { CategoryMeterCard } from "./CategoryMeterCard";
import type { SpendableCategoryItem } from "./LeftToSpendHero";

const GRID_CLASS = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4";

export interface CategoryTilesProps {
    categories: SpendableCategoryItem[];
    onSelectCategory?: (categoryId: string) => void;
    onNavigateBudget?: () => void;
}

export const CategoryTiles = React.memo(function CategoryTiles({
    categories,
    onSelectCategory,
    onNavigateBudget,
}: CategoryTilesProps) {
    if (categories.length === 0) return null;
    return (
        <section aria-label="Categories">
            <div className="flex min-h-11 items-center justify-between gap-3 px-1">
                <h2 className="section-title">Categories</h2>
                {onNavigateBudget && (
                    <button
                        type="button"
                        onClick={onNavigateBudget}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-(--text-muted) transition-colors hover:text-(--text-ink)"
                    >
                        View Budget
                        <ChevronRight
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={2.5}
                            aria-hidden="true"
                        />
                    </button>
                )}
            </div>
            <div data-testid="category-tiles" className={GRID_CLASS}>
                {categories.map((cat) => (
                    <CategoryMeterCard
                        key={cat.id}
                        {...cat}
                        onSelect={onSelectCategory}
                        // No gap beside an odd last tile on a phone
                        className="max-sm:last:odd:col-span-2"
                    />
                ))}
            </div>
        </section>
    );
});

export function CategoryTilesSkeleton() {
    return (
        <div aria-hidden="true">
            <div className="flex min-h-11 items-center px-1">
                <Skeleton className="h-4 w-20" />
            </div>
            <div className={GRID_CLASS}>
                {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-30 rounded-[22px]" />
                ))}
            </div>
        </div>
    );
}

export default CategoryTiles;
