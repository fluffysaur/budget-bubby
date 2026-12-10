/**
 * Mobile Bottom Navigation Bar
 * Fixed 4-tab navigation bar for mobile viewports with a centered Quick Add button
 * that sits in an upward bump of the bar's top border:
 * 1. Home (Dashboard)
 * 2. Spend (Expenses & Budget)
 * +  Quick Add Expense (FAB)
 * 3. Accounts (Accounts & Net Worth)
 * 4. Plan (Goals, Recurring & Loans)
 */

import {
    House,
    Plus,
    Receipt,
    Landmark,
    Compass,
} from "lucide-react";
import { feedback } from "../../lib/delight/feedback";
import { formatBadgeCount } from "../../hooks/useInboxBadge";

export interface MobileBottomNavProps {
    activeTab?: string;
    onSelectTab?: (tab: string) => void;
    onQuickAdd?: () => void;
    /** Inbox items to sort, shown on the Spend tab. */
    spendBadgeCount?: number;
    className?: string;
}

export function MobileBottomNav({
    activeTab = "dashboard",
    onSelectTab,
    onQuickAdd,
    spendBadgeCount = 0,
    className = "",
}: MobileBottomNavProps) {
    const isSpendActive =
        activeTab === "spend" ||
        activeTab === "expenses" ||
        activeTab === "budget";
    const isPlanActive = [
        "plan",
        "goals",
        "piggy",
        "loans",
        "recurring",
    ].includes(activeTab);

    const handleSelectTab = (tab: string, isCurrentlyActive: boolean) => {
        if (!isCurrentlyActive) {
            feedback.routine("tab");
        }
        onSelectTab?.(tab);
    };

    return (
        <nav
            aria-label="Mobile Navigation"
            className={`md:hidden fixed bottom-0 left-0 right-0 z-40 bg-(--bg-card) border-t-2 border-(--border-ink) transition-colors duration-200 pb-[env(safe-area-inset-bottom,0px)] ${className}`}
        >
            <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-2 relative">
                {/* Tab 1: Home / Dashboard */}
                <button
                    type="button"
                    onClick={() =>
                        handleSelectTab("dashboard", activeTab === "dashboard")
                    }
                    aria-label="Home"
                    aria-current={
                        activeTab === "dashboard" ? "page" : undefined
                    }
                    className={`flex flex-col items-center justify-end h-full pb-1.5 transition-press active:translate-x-0.5 active:translate-y-0.5 cursor-pointer ${
                        activeTab === "dashboard"
                            ? "text-(--text-ink) font-black"
                            : "text-(--text-muted) hover:text-(--text-ink)"
                    }`}
                >
                    <div
                        className={`p-1 mb-1 rounded-xl transition-colors ${
                            activeTab === "dashboard"
                                ? "bg-(--pastel-lilac) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm animate-pill-pop"
                                : ""
                        }`}
                    >
                        <House
                            className="h-5 w-5"
                            strokeWidth={2.5}
                        />
                    </div>
                    <span className="text-2xs font-bold leading-tight">
                        Home
                    </span>
                </button>

                {/* Tab 2: Spend & Budget */}
                <button
                    type="button"
                    onClick={() => handleSelectTab("spend", isSpendActive)}
                    aria-label={
                        spendBadgeCount > 0
                            ? `Spend, ${spendBadgeCount} to sort`
                            : "Spend"
                    }
                    aria-current={isSpendActive ? "page" : undefined}
                    className={`relative flex flex-col items-center justify-end h-full pb-1.5 transition-press active:translate-x-0.5 active:translate-y-0.5 cursor-pointer ${
                        isSpendActive
                            ? "text-(--text-ink) font-black"
                            : "text-(--text-muted) hover:text-(--text-ink)"
                    }`}
                >
                    <div
                        className={`p-1 mb-1 rounded-xl transition-colors ${
                            isSpendActive
                                ? "bg-(--pastel-butter) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm animate-pill-pop"
                                : ""
                        }`}
                    >
                        <Receipt className="h-5 w-5" strokeWidth={2.5} />
                    </div>
                    {spendBadgeCount > 0 && (
                        <span
                            aria-hidden="true"
                            data-testid="spend-inbox-badge"
                            className="absolute top-1.5 right-[calc(50%-1.375rem)] min-w-5 rounded-full border-2 border-(--border-ink) bg-(--pastel-coral-light) px-1 text-center text-2xs font-black leading-4 text-(--text-ink)"
                        >
                            {formatBadgeCount(spendBadgeCount)}
                        </span>
                    )}
                    <span className="text-2xs font-bold leading-tight">
                        Spend
                    </span>
                </button>

                {/* Center Quick Add: a round button sitting in an upward bump of the bar's ink line */}
                <button
                    type="button"
                    onClick={() => {
                        feedback.routine("fab");
                        onQuickAdd?.();
                    }}
                    aria-label="Add"
                    className="group relative flex flex-col items-center justify-end h-full pb-1.5 text-(--text-muted) hover:text-(--text-ink) cursor-pointer focus:outline-none focus-visible:[&>.fab-face]:ring-2 focus-visible:[&>.fab-face]:ring-(--border-ink) focus-visible:[&>.fab-face]:ring-offset-2 focus-visible:[&>.fab-face]:ring-offset-(--bg-card)"
                >
                    {/* Bump: a ring whose top arc continues the bar's top border */}
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-5.5 left-1/2 -translate-x-1/2 h-19 w-19 rounded-full border-2 border-(--border-ink) bg-(--bg-card) transition-colors duration-200"
                    />
                    {/* Cover: hides the ring's lower half inside the bar */}
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-20 bg-(--bg-card) transition-colors duration-200"
                    />
                    <span
                        aria-hidden="true"
                        className="fab-face absolute -top-3.5 left-1/2 -ml-6.25 flex items-center justify-center h-12.5 w-12.5 rounded-full bg-(--pastel-lilac) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute group-hover:scale-105 group-active:scale-96 group-active:translate-x-0.5 group-active:translate-y-0.5 group-active:shadow-none transition-press"
                    >
                        <Plus className="h-6.5 w-6.5 stroke-3" />
                    </span>
                    <span className="relative text-2xs font-bold leading-tight transition-colors">
                        Add
                    </span>
                </button>

                {/* Tab 3: Accounts & Net Worth */}
                <button
                    type="button"
                    onClick={() =>
                        handleSelectTab("accounts", activeTab === "accounts")
                    }
                    aria-label="Accounts"
                    aria-current={activeTab === "accounts" ? "page" : undefined}
                    className={`flex flex-col items-center justify-end h-full pb-1.5 transition-press active:translate-x-0.5 active:translate-y-0.5 cursor-pointer ${
                        activeTab === "accounts"
                            ? "text-(--text-ink) font-black"
                            : "text-(--text-muted) hover:text-(--text-ink)"
                    }`}
                >
                    <div
                        className={`p-1 mb-1 rounded-xl transition-colors ${
                            activeTab === "accounts"
                                ? "bg-(--pastel-pink) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm animate-pill-pop"
                                : ""
                        }`}
                    >
                        <Landmark className="h-5 w-5" strokeWidth={2.5} />
                    </div>
                    <span className="text-2xs font-bold leading-tight">
                        Accounts
                    </span>
                </button>

                {/* Tab 4: Plan (Goals, Recurring, Loans) */}
                <button
                    type="button"
                    onClick={() => handleSelectTab("plan", isPlanActive)}
                    aria-label="Plan"
                    aria-current={isPlanActive ? "page" : undefined}
                    className={`flex flex-col items-center justify-end h-full pb-1.5 transition-press active:translate-x-0.5 active:translate-y-0.5 cursor-pointer ${
                        isPlanActive
                            ? "text-(--text-ink) font-black"
                            : "text-(--text-muted) hover:text-(--text-ink)"
                    }`}
                >
                    <div
                        className={`p-1 mb-1 rounded-xl transition-colors ${
                            isPlanActive
                                ? "bg-(--pastel-mint) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm animate-pill-pop"
                                : ""
                        }`}
                    >
                        <Compass className="h-5 w-5" strokeWidth={2.5} />
                    </div>
                    <span className="text-2xs font-bold leading-tight">
                        Plan
                    </span>
                </button>
            </div>
        </nav>
    );
}

export default MobileBottomNav;
