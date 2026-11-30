import { MONTH_NAMES_SHORT } from "./dateUtils";

/** 18000 -> "18k", 2500 -> "2.5k", 640 -> "640". */
export function formatMilesCompact(value: number): string {
    if (!Number.isFinite(value)) return "0";
    const abs = Math.abs(value);
    if (abs < 1000) return String(Math.round(value));
    const thousands = value / 1000;
    const rounded =
        abs < 10_000 ? Math.round(thousands * 10) / 10 : Math.round(thousands);
    return `${rounded}k`;
}

/** "2027-01-15" -> "15 Jan". Returns the input unchanged when unparseable. */
export function formatShortDate(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!match) return iso;
    const month = MONTH_NAMES_SHORT[Number(match[2]) - 1];
    if (!month) return iso;
    return `${Number(match[3])} ${month}`;
}

/** 0 -> "today", 5 -> "5d ago", 21 -> "3w ago", 75 -> "2mo ago". */
export function formatAgeShort(daysAgo: number): string {
    if (daysAgo <= 0) return "today";
    if (daysAgo < 7) return `${daysAgo}d ago`;
    if (daysAgo < 60) return `${Math.floor(daysAgo / 7)}w ago`;
    return `${Math.floor(daysAgo / 30)}mo ago`;
}
