/**
 * Page name + icon for each in-app route a "What's new" item can link to,
 * shown on its "Open <page>" button. Every `to` in `src/data/releaseNotes.ts`
 * must have an entry here (enforced by a unit test).
 */

import type { LucideIcon } from "lucide-react";
import {
    CalendarClock,
    CreditCard,
    Compass,
    Inbox,
    Landmark,
    House,
    PieChart,
    PiggyBank,
    Plane,
    Receipt,
    ReceiptText,
    Settings,
    Sparkles,
    Target,
    Zap,
} from "lucide-react";

export interface ReleaseNoteLink {
    label: string;
    icon: LucideIcon;
}

export const RELEASE_NOTE_LINKS: Record<string, ReleaseNoteLink> = {
    "/": { label: "Home", icon: House },
    "/dashboard": { label: "Home", icon: House },
    "/spend": { label: "Spend", icon: Receipt },
    "/expenses": { label: "Expenses", icon: Receipt },
    "/budget": { label: "Budget", icon: PieChart },
    "/spend/expenses": { label: "Expenses", icon: Receipt },
    "/spend/budget": { label: "Budget", icon: PieChart },
    "/fast-log": { label: "Fast Log", icon: Zap },
    "/inbox": { label: "Auto-logged", icon: Inbox },
    "/accounts": { label: "Accounts", icon: Landmark },
    "/accounts/balances": { label: "Accounts", icon: Landmark },
    "/accounts/cards": { label: "Credit Cards", icon: ReceiptText },
    "/accounts/miles": { label: "Miles", icon: Plane },
    "/plan": { label: "Plan", icon: Compass },
    "/goals": { label: "Goals", icon: Target },
    "/recurring": { label: "Recurring", icon: CalendarClock },
    "/loans": { label: "Loans", icon: CreditCard },
    "/plan/goals": { label: "Goals", icon: Target },
    "/plan/piggy": { label: "Piggy", icon: PiggyBank },
    "/plan/recurring": { label: "Recurring", icon: CalendarClock },
    "/plan/bonus": { label: "Bonus", icon: Sparkles },
    "/plan/loans": { label: "Loans", icon: CreditCard },
    "/settings": { label: "Settings", icon: Settings },
};

/** Looks up a route's page, ignoring any `?query` or `#hash`. */
export function getReleaseNoteLink(to: string): ReleaseNoteLink | undefined {
    const path = to.split(/[?#]/)[0];
    return RELEASE_NOTE_LINKS[path];
}
