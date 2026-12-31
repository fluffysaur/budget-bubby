/**
 * Household currency formatting, parsing, and masking utilities.
 * Preserves exact S$ / en-SG formatting for SGD and supports other ISO 4217
 * currencies via Intl.NumberFormat / symbol lookup.
 *
 * Which formatter to use:
 * - formatSGD: amounts that actually happened (balances, spend, income): S$1,234.50
 * - formatSGDEstimate: plans, projections, averages, limits, shortfalls: S$1,235
 * - formatSGDTarget: goal targets, whole units unless the target has cents
 * - formatSGDCompact: chart axes only
 */

import {
    DEFAULT_HOUSEHOLD_CURRENCY,
    getHouseholdCurrency,
} from "./householdLocale";

const formatterCache = new Map<string, Intl.NumberFormat>();
const symbolCache = new Map<string, string>();

function resolveCurrencyCode(currency?: string): string {
    const raw = (
        currency ||
        getHouseholdCurrency() ||
        DEFAULT_HOUSEHOLD_CURRENCY
    )
        .trim()
        .toUpperCase();
    return raw || DEFAULT_HOUSEHOLD_CURRENCY;
}

function getIntlFormatter(
    code: string,
    wholeUnitsOnly: boolean,
): Intl.NumberFormat | null {
    const key = `${code}:${wholeUnitsOnly ? "0" : "std"}`;
    const cached = formatterCache.get(key);
    if (cached) return cached;

    try {
        const nf = new Intl.NumberFormat(
            "en-SG",
            wholeUnitsOnly
                ? {
                      style: "currency",
                      currency: code,
                      currencyDisplay: "narrowSymbol",
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 0,
                  }
                : {
                      style: "currency",
                      currency: code,
                      currencyDisplay: "narrowSymbol",
                  },
        );
        formatterCache.set(key, nf);
        return nf;
    } catch {
        return null;
    }
}

export function getCurrencySymbol(
    currency: string = getHouseholdCurrency(),
): string {
    const code = resolveCurrencyCode(currency);
    if (code === "SGD") return "S$";

    const cached = symbolCache.get(code);
    if (cached) return cached;

    const nf = getIntlFormatter(code, false);
    const part = nf?.formatToParts(0).find((p) => p.type === "currency")?.value;
    const symbol = part || code;
    symbolCache.set(code, symbol);
    return symbol;
}

function formatWithIntl(
    amount: number,
    code: string,
    wholeUnitsOnly: boolean,
): string | null {
    const nf = getIntlFormatter(code, wholeUnitsOnly);
    if (!nf) return null;

    if (!isFinite(amount)) {
        return nf.format(0);
    }

    if (wholeUnitsOnly) {
        const rounded = Math.round(Math.abs(amount));
        if (rounded === 0) return nf.format(0);
        return nf.format(amount < 0 ? -rounded : rounded);
    }

    const digits = nf.resolvedOptions().maximumFractionDigits ?? 2;
    const factor = 10 ** digits;
    const rounded = Math.round(amount * factor) / factor;
    return nf.format(rounded === 0 ? 0 : rounded);
}

/**
 * Formats a number in the household currency (default SGD: S$X,XXX.XX).
 * Negative values are formatted with a preceding minus sign: -S$XX.XX.
 */
export function formatSGD(
    amount: number,
    currency: string = getHouseholdCurrency(),
): string {
    const code = resolveCurrencyCode(currency);
    if (code !== "SGD") {
        const formatted = formatWithIntl(amount, code, false);
        if (formatted !== null) return formatted;
    }

    if (isNaN(amount) || !isFinite(amount)) {
        return "S$0.00";
    }

    // Round to cents to avoid -0.00 or floating point artifacts
    const rounded = Math.round(amount * 100) / 100;
    const isNegative = rounded < 0;
    const absAmount = Math.abs(rounded);

    const formattedAbs = absAmount.toLocaleString("en-SG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

    return `${isNegative ? "-" : ""}S$${formattedAbs}`;
}

/**
 * Whole-unit currency (S$X,XXX), half-up rounding. For projections, rates, plans,
 * averages, limits and targets; actual amounts use formatSGD.
 * Never returns "-S$0"; non-finite values give "S$0".
 */
export function formatSGDEstimate(
    amount: number,
    currency: string = getHouseholdCurrency(),
): string {
    const code = resolveCurrencyCode(currency);
    if (code !== "SGD") {
        const formatted = formatWithIntl(amount, code, true);
        if (formatted !== null) return formatted;
    }

    if (!isFinite(amount)) return "S$0";
    const rounded = Math.round(Math.abs(amount));
    if (rounded === 0) return "S$0";
    return `${amount < 0 ? "-" : ""}S$${rounded.toLocaleString("en-SG")}`;
}

/**
 * Rounds up to the whole dollar, e.g. a shortfall of 400.01 becomes 401.
 * Float noise is ignored by rounding to cents first (400.0000001 stays 400).
 * Pair with formatSGDEstimate for shortfalls so the figure never understates.
 */
export function ceilToDollar(amount: number): number {
    if (!isFinite(amount)) return 0;
    return Math.ceil(Math.round(amount * 100) / 100);
}

/**
 * What a category has left, for cards and rows: whole dollars and the word
 * that goes with them. Rounded against the user (left down, over up), so it
 * never promises more than there is.
 */
export function formatLeft(remaining: number): {
    figure: string;
    word: "left" | "over";
} {
    const cents = Math.round(remaining * 100);
    return cents < 0
        ? { figure: formatSGDEstimate(ceilToDollar(-remaining)), word: "over" }
        : { figure: formatSGDEstimate(Math.floor(cents / 100)), word: "left" };
}

/**
 * Goal target amount: whole units when the target is a whole number
 * (S$55,000), otherwise full cents (S$5,000.50) so nothing is hidden.
 */
export function formatSGDTarget(
    amount: number,
    currency: string = getHouseholdCurrency(),
): string {
    const code = resolveCurrencyCode(currency);
    if (code !== "SGD") {
        const nf = getIntlFormatter(code, false);
        if (nf) {
            if (!isFinite(amount)) return formatSGDEstimate(0, code);
            const digits = nf.resolvedOptions().maximumFractionDigits ?? 2;
            if (digits === 0) return formatSGDEstimate(amount, code);
            const factor = 10 ** digits;
            const subunits = Math.round(amount * factor);
            return subunits % factor === 0
                ? formatSGDEstimate(subunits / factor, code)
                : formatSGD(amount, code);
        }
    }

    if (!isFinite(amount)) return "S$0";
    const cents = Math.round(amount * 100);
    return cents % 100 === 0
        ? formatSGDEstimate(cents / 100, "SGD")
        : formatSGD(amount, "SGD");
}

/**
 * Compact currency representation (e.g., S$500k, S$1.2M, S$1B). Only for chart
 * axes and tick labels, where space is fixed; use formatSGD or
 * formatSGDEstimate everywhere else.
 *
 * Formatting and rounding rules:
 * - Rounded to at most 1 decimal place using standard half-up rounding.
 * - Whole rounded values omit trailing ".0" (e.g. S$1M, S$2k).
 * - Threshold rollover: Tier selection occurs at the half-up rounding boundary
 *   (>= 999_950 rolls over to "M" so 999_999 formats as "S$1M" rather than "S$1000.0k";
 *   >= 999.5 rolls over to "k"; >= 999_950_000 rolls over to "B").
 * - Convention for near-whole amounts: 1,950 (1.95k) rounds half-up to 2.0k -> "S$2k"
 *   (trailing ".0" omitted). 1,940 (1.94k) rounds half-up to 1.9k -> "S$1.9k".
 * - Negative values format with leading minus sign before symbol: -S$1M, -S$2k.
 * - Negative values rounding to 0 format as S$0 (prevents negative zero "-S$0").
 */
export function formatSGDCompact(
    amount: number,
    currency: string = getHouseholdCurrency(),
): string {
    const code = resolveCurrencyCode(currency);
    const symbol =
        code === "SGD" || !getIntlFormatter(code, false)
            ? "S$"
            : getCurrencySymbol(code);

    if (isNaN(amount) || !isFinite(amount)) {
        return `${symbol}0`;
    }

    const absAmount = Math.abs(amount);

    let formatted: string;
    if (absAmount >= 999_950_000) {
        const val = Math.round((absAmount / 1_000_000_000) * 10) / 10;
        formatted = `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}B`;
    } else if (absAmount >= 999_950) {
        const val = Math.round((absAmount / 1_000_000) * 10) / 10;
        formatted = `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}M`;
    } else if (absAmount >= 999.5) {
        const val = Math.round((absAmount / 1_000) * 10) / 10;
        formatted = `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}k`;
    } else {
        formatted = Math.round(absAmount).toLocaleString("en-SG");
    }

    const isNegative = amount < 0 && formatted !== "0";
    return `${isNegative ? "-" : ""}${symbol}${formatted}`;
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parses user input currency string into a valid number.
 * Strips whitespace, currency symbols/codes (S$, $, configured symbol), commas,
 * and handles accounting negative notation (X).
 */
export function parseSGD(
    value: string,
    currency: string = getHouseholdCurrency(),
): number {
    if (!value || typeof value !== "string") {
        return 0;
    }

    const trimmed = value.trim();
    if (!trimmed) {
        return 0;
    }

    let isNegative = false;
    let clean = trimmed;

    // Accounting parenthetical negative notation: (S$50)
    if (clean.startsWith("(") && clean.endsWith(")")) {
        isNegative = true;
        clean = clean.slice(1, -1).trim();
    }

    if (clean.startsWith("-")) {
        isNegative = true;
        clean = clean.slice(1).trim();
    }

    const code = resolveCurrencyCode(currency);
    const symbol = getCurrencySymbol(code);

    // Strip configured currency symbol/code as well as common S$ / $ prefixes
    const prefixes = [
        escapeRegExp(symbol),
        escapeRegExp(code),
        "[sS]?\\$",
    ].join("|");
    clean = clean
        .replace(new RegExp(`^(?:${prefixes})\\s*`, "i"), "")
        .replace(/,/g, "")
        .trim();

    const parsed = parseFloat(clean);
    if (isNaN(parsed) || !isFinite(parsed)) {
        return 0;
    }

    const result = isNegative ? -parsed : parsed;
    return Math.round(result * 100) / 100;
}

/** Matches amounts produced by formatSGD / formatSGDEstimate / formatSGDCompact, e.g. -S$1,234.50, S$2k. */
const SGD_AMOUNT_PATTERN = /-?S\$[\d,]+(?:\.\d+)?[kMB]?/g;

/** Replaces every formatted household currency amount in a string with a bullet mask. */
export function maskSGDText(
    text: string,
    mask = "••••",
    currency: string = getHouseholdCurrency(),
): string {
    const code = resolveCurrencyCode(currency);
    if (code === "SGD" || !getIntlFormatter(code, false)) {
        return text.replace(SGD_AMOUNT_PATTERN, mask);
    }
    const symbol = escapeRegExp(getCurrencySymbol(code));
    const pattern = new RegExp(
        `-?(?:S\\$|${symbol}\\s*)[\\d,]+(?:\\.\\d+)?[kMB]?`,
        "g",
    );
    return text.replace(pattern, mask);
}
