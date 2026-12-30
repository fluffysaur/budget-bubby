/**
 * Paths of every Spend, Accounts and Plan page, and the redirects for links
 * from before pages had their own path. No icons or browser code: the
 * send-reminders function bundles this for its push links.
 */

export type SectionId = "spend" | "accounts" | "plan";
export type SpendSubTab = "expenses" | "budget";
export type AccountsSubTab = "accounts" | "credit_cards" | "miles";
export type PlanSubTab = "goals" | "piggy" | "recurring" | "bonus";

export interface SectionPageIds {
    spend: SpendSubTab;
    accounts: AccountsSubTab;
    plan: PlanSubTab;
}

type PagePaths = { [S in SectionId]: Record<SectionPageIds[S], string> };

const PAGE_PATHS: PagePaths = {
    spend: {
        expenses: "/spend/expenses",
        budget: "/spend/budget",
    },
    accounts: {
        accounts: "/accounts/balances",
        credit_cards: "/accounts/cards",
        miles: "/accounts/miles",
    },
    plan: {
        goals: "/plan/goals",
        piggy: "/plan/piggy",
        recurring: "/plan/recurring",
        bonus: "/plan/bonus",
    },
};

const SECTION_IDS = Object.keys(PAGE_PATHS) as SectionId[];

/** Page paths from before sections. Old pushes and home screen shortcuts use them. */
const OLD_PATHS: Record<string, string> = {
    "/expenses": PAGE_PATHS.spend.expenses,
    "/budget": PAGE_PATHS.spend.budget,
    "/goals": PAGE_PATHS.plan.goals,
    "/piggy": PAGE_PATHS.plan.piggy,
    "/recurring": PAGE_PATHS.plan.recurring,
    // Loans has no page yet
    "/loans": "/plan",
};

/** Link that opens a page directly, skipping the menu. */
export function sectionPagePath<S extends SectionId>(
    section: S,
    page: SectionPageIds[S],
): string {
    return PAGE_PATHS[section][page];
}

/** Link that opens Goals, on one goal when given its id. */
export function goalPath(goalId?: string): string {
    const path = PAGE_PATHS.plan.goals;
    return goalId ? `${path}?goalId=${encodeURIComponent(goalId)}` : path;
}

/** What a link to Expenses asks for: one category in one month. */
export interface ExpensesLink {
    categoryId: string;
    /** 'YYYY-MM' */
    month: string;
}

/** Link that opens Expenses filtered to one category in one month. */
export function expensesPath({ categoryId, month }: ExpensesLink): string {
    const params = new URLSearchParams({ category: categoryId, month });
    return `${PAGE_PATHS.spend.expenses}?${params}`;
}

/** Reads a link made by `expensesPath`; null when the URL isn't one. */
export function parseExpensesLink(
    pathname: string,
    search: string,
): ExpensesLink | null {
    if (trimSlash(pathname) !== PAGE_PATHS.spend.expenses) return null;
    const params = new URLSearchParams(search);
    const categoryId = params.get("category");
    const month = params.get("month");
    if (!categoryId || !month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        return null;
    }
    return { categoryId, month };
}

const SET_ASIDE_PARAM = "show";
const SET_ASIDE_VALUE = "set-aside";

/** Link that opens Budget at the Set aside section. */
export function setAsidePath(): string {
    return `${PAGE_PATHS.spend.budget}?${SET_ASIDE_PARAM}=${SET_ASIDE_VALUE}`;
}

/**
 * The search left once a `setAsidePath` link is handled (a tapped push also
 * carries `?read=`), or null when the URL isn't one.
 */
export function consumeSetAsideLink(
    pathname: string,
    search: string,
): string | null {
    if (trimSlash(pathname) !== PAGE_PATHS.spend.budget) return null;
    const params = new URLSearchParams(search);
    if (params.get(SET_ASIDE_PARAM) !== SET_ASIDE_VALUE) return null;
    params.delete(SET_ASIDE_PARAM);
    const rest = params.toString();
    return rest ? `?${rest}` : "";
}

export interface SectionLocation {
    section: SectionId;
    /** Null for a bare section URL: the menu on phones, the first tab on desktop. */
    page: string | null;
}

function trimSlash(pathname: string): string {
    return pathname.replace(/\/+$/, "");
}

/** The section and page a path opens, or null outside the three sections. */
export function resolveSection(pathname: string): SectionLocation | null {
    const path = trimSlash(pathname);
    for (const section of SECTION_IDS) {
        if (path === `/${section}`) return { section, page: null };
        const match = Object.entries(PAGE_PATHS[section]).find(
            ([, pagePath]) => pagePath === path,
        );
        if (match) return { section, page: match[0] };
    }
    return null;
}

/**
 * Where an old link (`/budget`, `/accounts?tab=miles`) lives now, keeping its
 * other params, or null when the URL needs no redirect. An unknown page of a
 * section goes to the section.
 */
export function redirectOldLink(
    pathname: string,
    search = "",
): { pathname: string; search: string } | null {
    if (resolveSection(pathname)?.page) return null;

    const path = trimSlash(pathname);
    const oldPath = Object.hasOwn(OLD_PATHS, path) ? OLD_PATHS[path] : null;
    const section = SECTION_IDS.find(
        (id) =>
            path === `/${id}` ||
            path.startsWith(`/${id}/`) ||
            oldPath === `/${id}` ||
            oldPath?.startsWith(`/${id}/`),
    );
    if (!section) return null;

    const params = new URLSearchParams(search);
    const tab = params.get("tab");
    params.delete("tab");

    // A goal link wins over ?tab=, which wins over the path
    const pages: Record<string, string> = PAGE_PATHS[section];
    const target =
        section === "plan" && params.get("goalId")
            ? PAGE_PATHS.plan.goals
            : tab && Object.hasOwn(pages, tab)
              ? pages[tab]
              : (oldPath ?? `/${section}`);
    if (target === path) return null;

    const rest = params.toString();
    return { pathname: target, search: rest ? `?${rest}` : "" };
}
