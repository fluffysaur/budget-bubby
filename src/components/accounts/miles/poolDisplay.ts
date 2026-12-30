/**
 * Wording for a miles pool, shared by its row and its sheet.
 */

import type { MilesPool } from "../../../types/finance";
import {
    formatMilesCount,
    getPoolPrimaryConversion,
} from "../../../lib/milesMath";
import { getAirlineLabel } from "../../../lib/milesPresets";
import { getPresetInitials } from "../../../lib/milesPresetSearch";

/** What a points pool is worth in its best airline, if it has rules. */
export function getConversionText(pool: MilesPool): string | null {
    if (pool.kind !== "bank_points") return null;
    const primary = getPoolPrimaryConversion(pool);
    if (primary && primary.result.convertibleMiles > 0) {
        return `≈ ${formatMilesCount(primary.result.convertibleMiles)} ${getAirlineLabel(primary.airlineCode)}`;
    }
    return pool.conversion_rules.length > 0 ? "Below 1 block" : null;
}

export function getTileLabel(pool: MilesPool): string {
    if (pool.kind === "airline" && pool.airline_code) {
        return pool.airline_code.slice(0, 3).toUpperCase();
    }
    return getPresetInitials(pool.name);
}

/** Null when the unit just repeats the pool's name. */
export function getUnitText(pool: MilesPool): string | null {
    return pool.unit_label.trim().toLowerCase() ===
        pool.name.trim().toLowerCase()
        ? null
        : pool.unit_label;
}
