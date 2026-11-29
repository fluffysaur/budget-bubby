import React from "react";
import { Card, type CardVariant } from "./Card";

export interface EmptyStateCardProps {
    icon?: React.ReactNode;
    /** Larger artwork shown above the title instead of the boxed icon. */
    illustration?: React.ReactNode;
    title: React.ReactNode;
    description?: React.ReactNode;
    action?: React.ReactNode;
    variant?: CardVariant;
    /** Tighter, flat style for nesting inside another card. */
    compact?: boolean;
    className?: string;
}

export function EmptyStateCard({
    icon,
    illustration,
    title,
    description,
    action,
    variant = "cream",
    compact = false,
    className = "",
}: EmptyStateCardProps) {
    return (
        <Card
            variant={variant}
            elevation={compact ? "subtle" : "tactile"}
            padding={compact ? "md" : "none"}
            className={`flex flex-col items-center justify-center text-center ${compact ? "" : "p-8 sm:p-12"} ${className}`}
        >
            {illustration && (
                <div className="mb-4 shrink-0">{illustration}</div>
            )}
            {!illustration && icon && (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-(--pastel-lilac) dark:bg-purple-950/40 text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm mb-3 shrink-0">
                    {icon}
                </div>
            )}
            <h3 className="text-base sm:text-lg font-bold text-(--text-ink) font-display">
                {title}
            </h3>
            {description && (
                <p className="mt-1.5 text-xs sm:text-sm text-(--text-muted) max-w-sm mx-auto leading-relaxed">
                    {description}
                </p>
            )}
            {action && <div className="mt-4">{action}</div>}
        </Card>
    );
}

export default EmptyStateCard;
