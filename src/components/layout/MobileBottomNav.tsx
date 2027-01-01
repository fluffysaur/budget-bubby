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
import { m, useReducedMotion } from "motion/react";
import { feedback } from "../../lib/delight/feedback";
import { formatBadgeCount } from "../../hooks/useInboxBadge";
import { springSnappy } from "../../lib/motion";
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
    const reduce = useReducedMotion();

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
                <span className="relative flex h-7 w-12 items-center justify-center rounded-full">
                    {isActive && (
                        <m.span
                            layoutId={
                                reduce ? undefined : "mobile-dock-active-pill"
                            }
                            transition={springSnappy}
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 rounded-full ${pill}`}
                        />
                    )}
                    <StickerIcon
                        icon={icon}
                        variant={isActive ? "sticker" : "line"}
                        className={`relative z-10 ${isActive ? "h-6.5 w-6.5" : "h-6 w-6"}`}
                    />
                </span>
                {/* Same layer as the icon but later in the DOM, so it stays on top */}
                {badgeCount > 0 && (
                    <span
                        aria-hidden="true"
                        data-testid="spend-inbox-badge"
                        className="absolute top-1.5 right-[calc(50%-1.5rem)] z-10 min-w-4 rounded-full bg-(--peony) px-1 text-center text-2xs font-bold leading-4 text-(--text-on-pastel) ring-2 ring-(--bg-card)"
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

                {/* Raised flat peony Add button with a halo in the page colour.
                    Above the tabs, so the active pill glides behind it. Sized in
                    px: growing with the phone's text would cover the Spend badge */}
                <button
                    type="button"
                    onClick={() => {
                        feedback.routine("fab");
                        onQuickAdd?.();
                    }}
                    aria-label="Add"
                    className="group relative z-20 h-full cursor-pointer focus:outline-none"
                >
                    <span
                        aria-hidden="true"
                        className="absolute -top-4 left-1/2 -ml-[27px] flex h-[54px] w-[54px] items-center justify-center rounded-full bg-(--button-main) text-(--button-main-ink) ring-[3.5px] ring-(--bg-canvas) transition-press group-active:scale-[0.92] group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-(--text-ink)"
                    >
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 12 12"
                            fill="currentColor"
                            className="pointer-events-none absolute top-[8px] right-[10px] h-[10px] w-[10px] text-white/75 bold:hidden"
                        >
                            <path d="M6 0L7.4 4.6L12 6L7.4 7.4L6 12L4.6 7.4L0 6L4.6 4.6Z" />
                        </svg>
                        <Plus className="h-[26px] w-[26px] stroke-3" />
                    </span>
                </button>

                {RIGHT_TABS.map(renderTab)}
            </div>
        </nav>
    );
}

export default MobileBottomNav;
