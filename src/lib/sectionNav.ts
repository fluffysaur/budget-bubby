/**
 * The three sections with more than one page (Spend, Accounts, Plan): their
 * pages, links, and which page a URL opens. On phones a bare section URL
 * (`/spend`, `/accounts`, `/plan`) opens the section's menu instead of a page.
 */

import type { LucideIcon } from "lucide-react";
import {
    CalendarClock,
    CreditCard,
    PieChart,
    PiggyBank,
    Plane,
    Receipt,
    ReceiptText,
    Sparkles,
    Target,
    Wallet,
} from "lucide-react";

export type SectionId = "spend" | "accounts" | "plan";

export interface SectionPage<T extends string = string> {
    id: T;
    label: string;
    icon: LucideIcon;
}

export type SpendSubTab = "expenses" | "budget";
export type AccountsSubTab = "accounts" | "credit_cards" | "miles";
export type PlanSubTab = "goals" | "piggy" | "recurring" | "bonus" | "loans";

export const SPEND_PAGES: SectionPage<SpendSubTab>[] = [
    { id: "expenses", label: "Expenses", icon: Receipt },
    { id: "budget", label: "Budget", icon: PieChart },
];

export const ACCOUNTS_PAGES: SectionPage<AccountsSubTab>[] = [
    { id: "accounts", label: "Accounts", icon: Wallet },
    { id: "credit_cards", label: "Credit Cards", icon: ReceiptText },
    { id: "miles", label: "Miles", icon: Plane },
];

export const PLAN_PAGES: SectionPage<PlanSubTab>[] = [
    { id: "goals", label: "Goals", icon: Target },
    { id: "piggy", label: "Piggy", icon: PiggyBank },
    { id: "recurring", label: "Recurring", icon: CalendarClock },
    { id: "bonus", label: "Bonus", icon: Sparkles },
    { id: "loans", label: "Loans", icon: CreditCard },
];

export const SECTIONS: Record<
    SectionId,
    { title: string; pages: SectionPage[] }
> = {
    spend: { title: "Spend", pages: SPEND_PAGES },
    accounts: { title: "Accounts", pages: ACCOUNTS_PAGES },
    plan: { title: "Plan", pages: PLAN_PAGES },
};

/** Paths that open one page of a section without a `tab` param. */
const DIRECT_PATHS: Record<string, { section: SectionId; page: string }> = {
    "/expenses": { section: "spend", page: "expenses" },
    "/budget": { section: "spend", page: "budget" },
    "/goals": { section: "plan", page: "goals" },
    "/piggy": { section: "plan", page: "piggy" },
    "/recurring": { section: "plan", page: "recurring" },
    "/loans": { section: "plan", page: "loans" },
};

export interface SectionLocation {
    section: SectionId;
    /** Null for a bare section URL: the menu on phones, the first tab on desktop. */
    page: string | null;
}

/** The section and page a URL opens, or null outside the three sections. */
export function resolveSection(
    pathname: string,
    search = "",
): SectionLocation | null {
    const path = pathname.replace(/\/+$/, "");
    const params = new URLSearchParams(search);
    const tab = params.get("tab");
    const direct = DIRECT_PATHS[path];
    const section =
        direct?.section ??
        (Object.keys(SECTIONS) as SectionId[]).find((id) => path === `/${id}`);
    if (!section) return null;

    // Same precedence as the pages: a goal link, then ?tab=, then the path
    if (section === "plan" && params.get("goalId")) {
        return { section, page: "goals" };
    }
    const fromTab = SECTIONS[section].pages.find((p) => p.id === tab)?.id;
    return { section, page: fromTab ?? direct?.page ?? null };
}

/** Link that opens a page directly, skipping the menu. */
export function sectionPagePath(section: SectionId, page: string): string {
    return `/${section}?tab=${page}`;
}
