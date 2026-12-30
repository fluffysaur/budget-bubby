import React, { useId } from "react";
import { m } from "motion/react";
import { springSnappy } from "../../lib/motion";

export interface TabItem<T extends string = string> {
    id: T;
    label: React.ReactNode;
    icon?: React.ReactNode;
    badge?: React.ReactNode;
}

export interface SegmentedTabsProps<T extends string = string> {
    tabs: TabItem<T>[];
    activeTab: T;
    onChange: (tabId: T) => void;
    accent?: "lilac" | "butter" | "white" | "mint";
    size?: "sm" | "md";
    className?: string;
    /** Extra classes for every tab button, e.g. a fixed height. */
    tabClassName?: string;
    ariaLabel?: string;
    layoutId?: string;
}

// The label is the indicator's sibling, so its colour goes on the button
const accentMap = {
    lilac: { fill: "bg-(--pastel-lilac)", text: "text-(--text-on-pastel)" },
    butter: { fill: "bg-(--pastel-butter)", text: "text-(--text-on-pastel)" },
    mint: { fill: "bg-(--pastel-mint)", text: "text-(--text-on-pastel)" },
    white: { fill: "bg-(--bg-card)", text: "text-(--text-ink)" },
};

export function SegmentedTabs<T extends string = string>({
    tabs,
    activeTab,
    onChange,
    accent = "lilac",
    size = "md",
    className = "",
    tabClassName = "",
    ariaLabel = "Navigation Tabs",
    layoutId,
}: SegmentedTabsProps<T>) {
    const generatedId = useId();
    const activeLayoutId = layoutId || generatedId;

    const sizeStyles =
        size === "sm"
            ? "px-2.5 py-1 text-xs"
            : "px-3 py-1.5 text-xs sm:text-sm";

    return (
        <nav
            aria-label={ariaLabel}
            className={`flex w-full sm:w-auto overflow-x-auto overflow-y-hidden touch-pan-x no-scrollbar items-center gap-1 p-1 rounded-full bg-(--border-subtle)/60 ${className}`}
        >
            {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => onChange(tab.id)}
                        className={`relative after:absolute after:-inset-2 after:content-[''] flex flex-1 sm:flex-initial justify-center items-center gap-1.5 rounded-full whitespace-nowrap transition-press active:scale-[0.97] cursor-pointer border border-transparent ${sizeStyles} ${tabClassName} ${
                            isActive
                                ? `font-bold ${accentMap[accent].text}`
                                : "font-semibold text-(--text-muted) hover:text-(--text-ink) hover:bg-(--bg-card)/60"
                        }`}
                    >
                        {isActive && (
                            <m.div
                                layoutId={`segmented-indicator-${activeLayoutId}`}
                                className={`pointer-events-none absolute inset-0 rounded-full shadow-slab border border-(--border-slab) ${accentMap[accent].fill}`}
                                transition={springSnappy}
                            />
                        )}
                        <span className="relative z-10 flex items-center gap-1.5">
                            {tab.icon && (
                                <span className="shrink-0">{tab.icon}</span>
                            )}
                            <span>{tab.label}</span>
                            {tab.badge && (
                                <span className="shrink-0">{tab.badge}</span>
                            )}
                        </span>
                    </button>
                );
            })}
        </nav>
    );
}

export default SegmentedTabs;
