/** Household-timezone date and time parts of an instant (default Asia/Singapore). Pure. */

import {
    DEFAULT_HOUSEHOLD_TIMEZONE,
    getHouseholdTimezone,
} from "../householdLocale";

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
    const tz = timeZone || DEFAULT_HOUSEHOLD_TIMEZONE;
    const cached = partsFormatterCache.get(tz);
    if (cached) return cached;

    try {
        const fmt = new Intl.DateTimeFormat("en-CA", {
            timeZone: tz,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
        });
        partsFormatterCache.set(tz, fmt);
        return fmt;
    } catch (err) {
        if (tz === DEFAULT_HOUSEHOLD_TIMEZONE) throw err;
        return getPartsFormatter(DEFAULT_HOUSEHOLD_TIMEZONE);
    }
}

export interface SgtDateTime {
    /** "YYYY-MM-DD" */
    date: string;
    /** "HH:MM" */
    time: string;
}

/** Returns null for an unparseable input. */
export function toSgtDateTime(
    value: string | Date,
    timeZone: string = getHouseholdTimezone(),
): SgtDateTime | null {
    const d = typeof value === "string" ? new Date(value) : value;
    if (Number.isNaN(d.getTime())) return null;
    const fmt = getPartsFormatter(timeZone);
    const parts: Record<string, string> = {};
    for (const p of fmt.formatToParts(d)) parts[p.type] = p.value;
    return {
        date: `${parts.year}-${parts.month}-${parts.day}`,
        time: `${parts.hour}:${parts.minute}`,
    };
}

/** "YYYY-MM-DD" shifted by whole days. */
export function shiftIsoDate(date: string, days: number): string {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
