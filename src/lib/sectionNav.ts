/**
 * The three sections with more than one page (Spend, Accounts, Plan) and their
 * page names and icons. Their links live in `sectionPaths.ts`. On phones a bare
 * section URL (`/spend`, `/accounts`, `/plan`) opens the section's menu.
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
import type {
    AccountsSubTab,
    PlanSubTab,
    SectionId,
    SectionPageIds,
    SpendSubTab,
} from "./sectionPaths";

export interface SectionPage<T extends string = string> {
    id: T;
    label: string;
    icon: LucideIcon;
}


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

export const SECTIONS: {
    [S in SectionId]: {
        title: string;
        pages: SectionPage<SectionPageIds[S]>[];
    };
} = {
    spend: { title: "Spend", pages: SPEND_PAGES },
    accounts: { title: "Accounts", pages: ACCOUNTS_PAGES },
    plan: { title: "Plan", pages: PLAN_PAGES },
};
