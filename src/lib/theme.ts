/** Shared theme helpers, used by HouseholdContext and the public legal pages. */

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "budget_buddy_theme";

export function readStoredTheme(): Theme {
    try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        if (stored === "light" || stored === "dark") return stored;
    } catch {
        // Storage unavailable in restricted environments
    }
    return "light";
}

export function applyThemeClass(theme: Theme): void {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", theme === "dark");
}

/** Resolve a CSS custom property (unwrapping nested `var(...)` references). */
export function resolveCssColorVar(cssVarName: string): string {
    if (typeof document === "undefined") return "";
    const styles = getComputedStyle(document.documentElement);
    let value = styles.getPropertyValue(cssVarName).trim();
    let depth = 0;
    while (value.startsWith("var(") && depth < 5) {
        const match = value.match(/^var\(\s*(--[^,\s)]+)/);
        if (!match) break;
        value = styles.getPropertyValue(match[1]).trim();
        depth += 1;
    }
    return value;
}

let baseThemeColorVar = "--bg-canvas";
const themeColorOverrides: { id: number; cssVar: string }[] = [];
let nextOverrideId = 0;
let darkObserver: MutationObserver | null = null;

function applyThemeColorMeta(): void {
    if (typeof document === "undefined") return;
    const meta = document.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"]',
    );
    if (!meta) return;
    const top = themeColorOverrides[themeColorOverrides.length - 1];
    const resolved = resolveCssColorVar(top ? top.cssVar : baseThemeColorVar);
    if (resolved) {
        meta.setAttribute("content", resolved);
    }
}

function ensureDarkObserver(): void {
    if (darkObserver || typeof document === "undefined") return;
    darkObserver = new MutationObserver(applyThemeColorMeta);
    darkObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
    });
}

/** Set the status bar colour for the current page (the active header surface). */
export function setBaseThemeColor(cssVarName: string): void {
    baseThemeColorVar = cssVarName;
    ensureDarkObserver();
    applyThemeColorMeta();
}

/**
 * Temporarily override the status bar colour (e.g. a full-height sheet with its
 * own header). Returns a release function; the topmost override wins.
 */
export function pushThemeColorOverride(cssVarName: string): () => void {
    const id = nextOverrideId++;
    themeColorOverrides.push({ id, cssVar: cssVarName });
    ensureDarkObserver();
    applyThemeColorMeta();
    return () => {
        const idx = themeColorOverrides.findIndex((o) => o.id === id);
        if (idx !== -1) themeColorOverrides.splice(idx, 1);
        applyThemeColorMeta();
    };
}
