/** Where the month's spending should be by now, for pace ticks and charts. */

import { daysInMonthOf } from "./bubby/dates";

export interface MonthPace {
    /** Share of the month that has passed, counting today (0-1). */
    elapsed: number;
    /** Days left, counting today. */
    daysLeft: number;
}

/** Null unless `month` ('YYYY-MM') is the month `today` ('YYYY-MM-DD') is in. */
export function getMonthPace(month: string, today: string): MonthPace | null {
    if (today.slice(0, 7) !== month) return null;
    const day = Number(today.slice(8, 10));
    const total = daysInMonthOf(today);
    return { elapsed: day / total, daysLeft: total - day + 1 };
}

/**
 * Running total for each day of `month` up to `today` (or the whole month once
 * it is over). Entries dated later are left out.
 */
export function cumulativeByDay(
    entries: readonly { date: string; amount: number }[],
    month: string,
    today: string,
): number[] {
    if (today.slice(0, 7) < month) return [];
    const last =
        today.slice(0, 7) === month
            ? Number(today.slice(8, 10))
            : daysInMonthOf(`${month}-01`);
    const perDay = new Array<number>(last).fill(0);
    for (const { date, amount } of entries) {
        if (date.slice(0, 7) !== month) continue;
        const day = Number(date.slice(8, 10));
        if (day >= 1 && day <= last) perDay[day - 1] += amount;
    }
    let total = 0;
    return perDay.map((v) => {
        total += v;
        return Math.round(total * 100) / 100;
    });
}
