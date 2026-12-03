/**
 * Mobile Bottom Navigation Bar
 * Fixed 4-tab navigation bar for mobile viewports with centered Quick Add floating action button (FAB):
 * 1. Home (Dashboard)
 * 2. Spend (Expenses & Budget)
 * +  Quick Add Expense (FAB)
 * 3. Accounts (Accounts & Net Worth)
 * 4. Plan (Goals, Recurring & Loans)
 */

import {
    LayoutDashboard,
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
                    aria-label="Dashboard"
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
                        <LayoutDashboard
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

                {/* Center Floating Quick Add Action (FAB) */}
                <div className="flex flex-col items-center justify-end h-full pb-1.5 relative group">
                    <button
                        type="button"
                        onClick={() => {
                            feedback.routine("fab");
                            onQuickAdd?.();
                        }}
                        aria-label="Quick Add"
                        className="absolute bottom-5.5 flex items-center justify-center w-12 h-12 rounded-2xl bg-(--pastel-lilac) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute group-hover:scale-105 active:scale-96 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-press cursor-pointer focus:outline-none"
                    >
                        <Plus className="h-6 w-6 stroke-3" />
                    </button>
                    <span className="text-2xs font-bold leading-tight text-(--text-muted) group-hover:text-(--text-ink) transition-colors pointer-events-none">
                        Quick Add
                    </span>
                </div>

                {/* Tab 3: Accounts & Net Worth */}
                <button
                    type="button"
                    onClick={() =>
                        handleSelectTab("accounts", activeTab === "accounts")
                    }
                    aria-label="Accounts"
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
