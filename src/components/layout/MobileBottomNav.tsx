/**
 * Mobile Bottom Navigation
 * A frosted pill dock floating above the safe area on phones: Home, Spend,
 * Accounts and Plan, with the raised Add button (Quick Add Expense) between.
 */

import {
    Compass,
    House,
    Landmark,
    Plus,
    Receipt,
    type LucideIcon,
} from "lucide-react";
import { feedback } from "../../lib/delight/feedback";
import { formatBadgeCount } from "../../hooks/useInboxBadge";
import { StickerIcon } from "../ui/stickers/StickerIcon";

export interface MobileBottomNavProps {
    activeTab?: string;
    onSelectTab?: (tab: string) => void;
    onQuickAdd?: () => void;
    /** Inbox items to sort, shown on the Spend tab. */
    spendBadgeCount?: number;
    className?: string;
}

interface DockTab {
    id: string;
    label: string;
    icon: LucideIcon;
    pill: string;
    /** Every active-tab id that lights this tab up. */
    matches: string[];
}

const LEFT_TABS: DockTab[] = [
    {
        id: "dashboard",
        label: "Home",
        icon: House,
        pill: "bg-(--pill-home)",
        matches: ["dashboard"],
    },
    {
        id: "spend",
        label: "Spend",
        icon: Receipt,
        pill: "bg-(--pill-spend)",
        matches: ["spend", "expenses", "budget"],
    },
];

const RIGHT_TABS: DockTab[] = [
    {
        id: "accounts",
        label: "Accounts",
        icon: Landmark,
        pill: "bg-(--pill-accounts)",
        matches: ["accounts"],
    },
    {
        id: "plan",
        label: "Plan",
        icon: Compass,
        pill: "bg-(--pill-plan)",
        matches: ["plan", "goals", "piggy", "recurring"],
    },
];

export function MobileBottomNav({
    activeTab = "dashboard",
    onSelectTab,
    onQuickAdd,
    spendBadgeCount = 0,
    className = "",
}: MobileBottomNavProps) {
    const renderTab = ({ id, label, icon, pill, matches }: DockTab) => {
        const isActive = matches.includes(activeTab);
        const badgeCount = id === "spend" ? spendBadgeCount : 0;
        return (
            <button
                key={id}
                type="button"
                onClick={() => {
                    if (!isActive) feedback.routine("tab");
                    onSelectTab?.(id);
                }}
                aria-label={
                    badgeCount > 0 ? `${label}, ${badgeCount} to sort` : label
                }
                aria-current={isActive ? "page" : undefined}
                className={`relative flex h-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full transition-press active:scale-[0.96] ${
                    isActive
                        ? "text-(--text-ink)"
                        : "text-(--text-muted) hover:text-(--text-ink)"
                }`}
            >
                <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                        isActive ? `${pill} animate-pill-pop` : ""
                    }`}
                >
                    <StickerIcon
                        icon={icon}
                        variant={isActive ? "sticker" : "line"}
                        className={isActive ? "h-6.5 w-6.5" : "h-6 w-6"}
                    />
                </span>
                {badgeCount > 0 && (
                    <span
                        aria-hidden="true"
                        data-testid="spend-inbox-badge"
                        className="absolute top-1.5 right-[calc(50%-1.5rem)] min-w-4 rounded-full bg-(--peony) px-1 text-center text-2xs font-bold leading-4 text-(--text-on-pastel) ring-2 ring-(--bg-card)"
                    >
                        {formatBadgeCount(badgeCount)}
                    </span>
                )}
                <span
                    className={`text-2xs leading-tight ${isActive ? "font-bold" : "font-semibold"}`}
                >
                    {label}
                </span>
            </button>
        );
    };

    return (
        <nav
            aria-label="Mobile Navigation"
            className={`md:hidden fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-40 mx-auto h-16 max-w-md rounded-full border border-(--border-slab) bg-(--bg-card)/92 px-1.5 shadow-dock backdrop-blur-md ${className}`}
        >
            <div className="grid h-full grid-cols-5">
                {LEFT_TABS.map(renderTab)}

                {/* Raised Peony Satin Add button with a halo in the page colour */}
                <button
                    type="button"
                    onClick={() => {
                        feedback.routine("fab");
                        onQuickAdd?.();
                    }}
                    aria-label="Add"
                    className="group relative h-full cursor-pointer focus:outline-none"
                >
                    <span
                        aria-hidden="true"
                        className="absolute -top-4 left-1/2 -ml-6.75 flex h-13.5 w-13.5 items-center justify-center rounded-full bg-(image:--satin-peony) text-(--text-on-pastel) shadow-satin ring-[3.5px] ring-(--bg-canvas) transition-press group-active:scale-[0.94] group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-(--text-ink)"
                    >
                        <Plus className="h-6.5 w-6.5 stroke-3" />
                    </span>
                </button>

                {RIGHT_TABS.map(renderTab)}
            </div>
        </nav>
    );
}

export default MobileBottomNav;
