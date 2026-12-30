import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { collapse } from "../../lib/motion";
import { Badge, BadgeVariant } from "./Badge";
import { usePrivacy } from "../../context/PrivacyContext";
import { maskMoneyNode } from "../../lib/maskMoney";

export interface CollapsibleSectionProps {
    title: React.ReactNode;
    subtitle?: React.ReactNode;
    badge?: React.ReactNode;
    badgeVariant?: BadgeVariant;
    summaryRight?: React.ReactNode;
    icon?: React.ReactNode;
    defaultOpen?: boolean;
    children: React.ReactNode;
    className?: string;
}

export function CollapsibleSection({
    title,
    subtitle,
    badge,
    badgeVariant = "slate",
    summaryRight,
    icon,
    defaultOpen = false,
    children,
    className = "",
}: CollapsibleSectionProps) {
    const { isPrivacyMode } = usePrivacy();
    const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);

    const renderBadge = () => {
        if (!badge) return null;
        if (typeof badge === "string" || typeof badge === "number") {
            return (
                <Badge
                    variant={badgeVariant}
                    size="sm"
                    className="shrink-0 font-semibold"
                >
                    {badge}
                </Badge>
            );
        }
        return <div className="shrink-0">{badge}</div>;
    };

    return (
        <div
            className={`rounded-[22px] border border-(--border-slab) bg-(--bg-card) shadow-slab overflow-hidden transition-colors ${className}`}
        >
            <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 sm:px-5 sm:py-4 text-left hover:bg-(--bg-cream) active:bg-(--bg-canvas) transition-colors cursor-pointer group"
            >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    {icon && (
                        <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-(--pastel-lilac-light) text-(--text-ink)">
                            {icon}
                        </div>
                    )}
                    <div className="min-w-0 flex-1">
                        <span className="block text-sm sm:text-base font-semibold text-(--text-ink) truncate font-display">
                            {title}
                        </span>
                        {subtitle && (
                            <p className="text-xs text-(--text-muted) truncate mt-0.5">
                                {maskMoneyNode(subtitle, isPrivacyMode)}
                            </p>
                        )}
                    </div>
                </div>

                <div className="shrink-0 flex items-center gap-2 sm:gap-2.5">
                    {renderBadge()}
                    {summaryRight && (
                        <div className="text-xs font-medium text-(--text-muted) hidden sm:block">
                            {maskMoneyNode(summaryRight, isPrivacyMode)}
                        </div>
                    )}
                    <div
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-press ${
                            isOpen
                                ? "rotate-90 text-(--text-ink)"
                                : "text-(--text-muted) group-hover:text-(--text-ink)"
                        }`}
                    >
                        <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                    </div>
                </div>
            </button>

            <AnimatePresence initial={false}>
                {isOpen && (
                    <m.div key="collapsible-content" {...collapse}>
                        <div className="border-t border-(--border-subtle) p-4 sm:p-5 bg-(--bg-card)">
                            {children}
                        </div>
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default CollapsibleSection;
