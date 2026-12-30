/**
 * The one type scale for money. Every rendered amount uses one of these,
 * via <CurrencyText size="..."> or (for StatCard values) MONEY_SIZE_CLASSES.lg.
 */
import type { CSSProperties } from "react";

export type MoneySize =
    "page" | "home" | "hero" | "lg" | "md" | "sm" | "inline";

/** The two that fit their container instead of stepping by string length. */
export type FigureSize = "page" | "home";

export const MONEY_BASE_CLASSES = "font-num tracking-tight whitespace-nowrap";

/** Character widths in em: Bricolage Grotesque 800, tabular, tracking-tight. */
const FIGURE_EM: Record<string, number> = {
    ",": 0.17,
    ".": 0.22,
    "-": 0.29,
    "•": 0.33,
};

/**
 * Sets `--figure-em` (how wide the text is, in em) so a page figure can shrink
 * to stay on one line. Pass the final value, not a count-up frame, and put the
 * figure inside an `@container`.
 */
export function figureStyle(text: string): CSSProperties {
    let em = 0;
    for (const char of text) em += FIGURE_EM[char] ?? 0.57;
    return { "--figure-em": em.toFixed(2) } as CSSProperties;
}

export const MONEY_SIZE_CLASSES: Record<MoneySize, string> = {
    /** The one main figure of a page, straight on the page */
    page: "block text-[length:min(2.25rem,calc(100cqw/var(--figure-em)))] sm:text-[length:min(2.75rem,calc(100cqw/var(--figure-em)))] leading-[1.05] font-extrabold",
    /** Home's main figure, beside Bubby */
    home: "block text-[length:min(2.375rem,calc(100cqw/var(--figure-em)))] sm:text-[length:min(2.875rem,calc(100cqw/var(--figure-em)))] leading-[1.05] font-extrabold",
    /** Headline figure inside a sheet */
    hero: "text-3xl sm:text-4xl font-extrabold",
    /** Stat card and summary figures */
    lg: "text-xl sm:text-2xl font-extrabold",
    /** List rows and table cells */
    md: "text-sm sm:text-base font-bold",
    /** Small main amounts. Add `font-semibold` to a supporting one ("of S$X") */
    sm: "text-xs font-bold",
    /** Inherits the surrounding size. Same `font-semibold` rule as `sm` */
    inline: "font-bold",
};

const MONEY_SHRINK_TIERS: Record<
    Exclude<MoneySize, "inline" | FigureSize>,
    { medium: string; compact: string }
> = {
    hero: {
        medium: "text-2xl sm:text-3xl font-extrabold",
        compact: "text-xl sm:text-2xl font-extrabold",
    },
    lg: {
        medium: "text-lg sm:text-xl font-extrabold",
        compact: "text-base sm:text-lg font-extrabold",
    },
    md: {
        medium: "text-xs sm:text-sm font-bold",
        compact: "text-xs font-bold",
    },
    sm: {
        medium: "text-[11px] font-bold",
        compact: "text-[10px] font-bold",
    },
};

/**
 * Returns the Tailwind size class for a formatted money string, stepping down
 * when `autoShrink` is enabled and the string is long enough to risk wrapping
 * or overflowing narrow cards.
 */
export function getMoneySizeClass(
    size: MoneySize,
    charLength: number,
    autoShrink = false,
): string {
    if (
        !autoShrink ||
        size === "inline" ||
        size === "page" ||
        size === "home"
    ) {
        return MONEY_SIZE_CLASSES[size];
    }
    if (charLength >= 12) {
        return MONEY_SHRINK_TIERS[size].compact;
    }
    if (charLength >= 10) {
        return MONEY_SHRINK_TIERS[size].medium;
    }
    return MONEY_SIZE_CLASSES[size];
}
