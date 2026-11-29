/**
 * Category cap alerts: which spendable categories are over or nearing their
 * monthly cap. Shared by the Budget banner and the Home alerts carousel.
 *
 * - Over (>= 100%, uncovered): "exceeded"
 * - Over (>= 100%, absorbed by Buffer): "covered"
 * - Nearing (>= warning pct, < 100%): "warning"
 */

import type { MonthlyBudgetCategoryDetail } from "../types/finance";
import {
    computeBufferAbsorption,
    isBufferCategory,
    isSpendableCategory,
} from "./financialFormulas";

export const DEFAULT_WARNING_PCT = 80;

export interface OverCapAlert {
    id: string;
    name: string;
    spent: number;
    allocated: number;
    over: number;
    percentage: number;
    color?: string;
}

export interface NearCapAlert {
    id: string;
    name: string;
    spent: number;
    allocated: number;
    left: number;
    percentage: number;
    color?: string;
}

export interface CategoryLimitAlerts {
    exceededAlerts: OverCapAlert[];
    coveredAlerts: OverCapAlert[];
    warningAlerts: NearCapAlert[];
}

export function computeCategoryLimitAlerts(
    categories: MonthlyBudgetCategoryDetail[],
    warningPct?: number,
): CategoryLimitAlerts {
    const warningThreshold = warningPct || DEFAULT_WARNING_PCT;
    const absorption = computeBufferAbsorption(categories);
    const exceeded: OverCapAlert[] = [];
    const covered: OverCapAlert[] = [];
    const warning: NearCapAlert[] = [];

    for (const c of categories) {
        if (!isSpendableCategory(c.category || c.category_id)) continue;
        const allocated = c.allocated_amount || 0;
        const spent = c.actualSpent || 0;
        if (allocated <= 0) continue;

        const percentage = (spent / allocated) * 100;
        const name = c.category?.name || "Category";
        const catId = c.category_id || c.category?.id || "";
        const isBuffer = isBufferCategory(c.category || c.category_id);

        if (percentage >= 100) {
            const entry: OverCapAlert = {
                id: c.category_id,
                name,
                spent,
                allocated,
                over: spent - allocated,
                percentage: Math.round(percentage),
                color: c.category?.color,
            };
            if (
                !isBuffer &&
                absorption.categoryBreakdown[catId]?.status === "covered"
            ) {
                covered.push(entry);
            } else {
                exceeded.push(entry);
            }
        } else if (percentage >= warningThreshold) {
            warning.push({
                id: c.category_id,
                name,
                spent,
                allocated,
                left: allocated - spent,
                percentage: Math.round(percentage),
                color: c.category?.color,
            });
        }
    }

    return {
        exceededAlerts: exceeded,
        coveredAlerts: covered,
        warningAlerts: warning,
    };
}
