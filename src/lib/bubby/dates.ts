/**
 * Pure household-timezone calendar helpers for 'YYYY-MM-DD' strings.
 * Defaults to Asia/Singapore; uses Intl.DateTimeFormat for DST-safe conversion.
 */

import {
    DEFAULT_HOUSEHOLD_TIMEZONE,
    getHouseholdTimezone,
} from "../householdLocale";

const DAY_MS = 24 * 60 * 60 * 1000;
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

function formatParts(instant: Date, timeZone: string): Record<string, string> {
    const parts: Record<string, string> = {};
    for (const p of getPartsFormatter(timeZone).formatToParts(instant)) {
        parts[p.type] = p.value;
    }
    return parts;
}

/** Calendar date ('YYYY-MM-DD') in the household timezone for an instant. */
export function toSgtDateString(
    instant: Date = new Date(),
    timeZone: string = getHouseholdTimezone(),
): string {
    const parts = formatParts(instant, timeZone);
    return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Minutes since midnight in the household timezone for an instant. */
export function sgtMinutesOfDay(
    instant: Date = new Date(),
    timeZone: string = getHouseholdTimezone(),
): number {
    const parts = formatParts(instant, timeZone);
    return Number(parts.hour) * 60 + Number(parts.minute);
}

function toUtcMs(iso: string): number {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, days: number): string {
    return new Date(toUtcMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
    return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(iso: string): number {
    return new Date(toUtcMs(iso)).getUTCDay();
}

/** Monday of the week containing `iso` (weeks run Mon-Sun). */
export function mondayOf(iso: string): string {
    const offset = (weekdayOf(iso) + 6) % 7;
    return addDays(iso, -offset);
}

export function daysInMonthOf(iso: string): number {
    const [y, m] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** "HH:MM" -> minutes, or null when malformed. */
export function timeToMinutes(value: string | null | undefined): number | null {
    if (!value) return null;
    const match = /^(\d{1,2}):(\d{2})/.exec(value);
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
}
