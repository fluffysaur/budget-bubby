/**
 * Per-device preference for the unit shown in the Edit Budget allocation rows.
 * Stored in localStorage only; every access is guarded so private windows or
 * blocked storage fall back to the default.
 */

export type AllocationUnit = "percent" | "dollar";

export const ALLOCATION_UNIT_STORAGE_KEY = "bb.allocationUnit";
export const DEFAULT_ALLOCATION_UNIT: AllocationUnit = "percent";

export function getStoredAllocationUnit(): AllocationUnit {
    try {
        const raw = window.localStorage.getItem(ALLOCATION_UNIT_STORAGE_KEY);
        return raw === "dollar" || raw === "percent"
            ? raw
            : DEFAULT_ALLOCATION_UNIT;
    } catch {
        return DEFAULT_ALLOCATION_UNIT;
    }
}

export function setStoredAllocationUnit(unit: AllocationUnit): void {
    try {
        window.localStorage.setItem(ALLOCATION_UNIT_STORAGE_KEY, unit);
    } catch {
        // storage unavailable; the choice just won't persist
    }
}
