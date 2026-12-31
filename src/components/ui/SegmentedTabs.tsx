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
    className?: string;
    /** Extra classes for every tab button, e.g. a fixed height. */
    tabClassName?: string;
    ariaLabel?: string;
    layoutId?: string;
}

export function SegmentedTabs<T extends string = string>({
    tabs,
    activeTab,
    onChange,
    className = "",
    tabClassName = "",
    ariaLabel = "Navigation Tabs",
    layoutId,
}: SegmentedTabsProps<T>) {
    const generatedId = useId();
    const activeLayoutId = layoutId || generatedId;

    return (
        <nav
            aria-label={ariaLabel}
            className={`flex w-full sm:w-auto overflow-x-auto overflow-y-hidden touch-pan-x no-scrollbar items-center gap-1 p-1 rounded-full bg-(--oat) ${className}`}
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
                        className={`relative after:absolute after:-inset-1 after:content-[''] flex min-h-9 flex-1 sm:flex-initial justify-center items-center gap-1.5 rounded-full whitespace-nowrap transition-press active:scale-[0.97] cursor-pointer px-3 text-sm ${tabClassName} ${
                            isActive
                                ? "font-bold text-(--text-ink)"
                                : "font-semibold text-(--text-muted) hover:text-(--text-ink) hover:bg-(--bg-card)/60"
                        }`}
                    >
                        {isActive && (
                            <m.div
                                layoutId={`segmented-indicator-${activeLayoutId}`}
                                className="pointer-events-none absolute inset-0 rounded-full bg-(--tab-on) shadow-slab"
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
