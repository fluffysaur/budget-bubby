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

let transitionTimer: ReturnType<typeof setTimeout> | null = null;

/** Fade colours for a moment while the theme or accent changes. */
export function startThemeTransition(): void {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.add("theme-transition");
    if (transitionTimer) clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => {
        root.classList.remove("theme-transition");
        transitionTimer = null;
    }, 200);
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
let themeObserver: MutationObserver | null = null;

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

function ensureThemeObserver(): void {
    if (themeObserver || typeof document === "undefined") return;
    themeObserver = new MutationObserver(applyThemeColorMeta);
    themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-accent"],
    });
}

/** Set the status bar colour for the current page (the active header surface). */
export function setBaseThemeColor(cssVarName: string): void {
    baseThemeColorVar = cssVarName;
    ensureThemeObserver();
    applyThemeColorMeta();
}

/**
 * Temporarily override the status bar colour (e.g. a full-height sheet with its
 * own header). Returns a release function; the topmost override wins.
 */
export function pushThemeColorOverride(cssVarName: string): () => void {
    const id = nextOverrideId++;
    themeColorOverrides.push({ id, cssVar: cssVarName });
    ensureThemeObserver();
    applyThemeColorMeta();
    return () => {
        const idx = themeColorOverrides.findIndex((o) => o.id === id);
        if (idx !== -1) themeColorOverrides.splice(idx, 1);
        applyThemeColorMeta();
    };
}
