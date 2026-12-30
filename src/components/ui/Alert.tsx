import React from "react";
import {
    AlertTriangle,
    AlertCircle,
    Info,
    CheckCircle2,
    X,
} from "lucide-react";

export type AlertVariant = "danger" | "warning" | "info" | "success";

export interface AlertProps {
    variant?: AlertVariant;
    title?: React.ReactNode;
    children: React.ReactNode;
    icon?: React.ReactNode;
    action?: React.ReactNode;
    onClose?: () => void;
    className?: string;
}

const variantStyles: Record<
    AlertVariant,
    {
        container: string;
        icon: string;
        defaultIcon: React.FC<{
            className?: string;
            strokeWidth?: number | string;
        }>;
    }
> = {
    danger: {
        container: "bg-(--accent-coral-subtle) text-(--accent-coral-ink)",
        icon: "text-(--accent-coral)",
        defaultIcon: AlertTriangle,
    },
    warning: {
        container: "bg-(--tone-near-bg) text-(--tone-near-text)",
        icon: "text-(--tone-near-text)",
        defaultIcon: AlertCircle,
    },
    info: {
        container: "bg-(--pastel-lilac-light) text-(--text-ink)",
        icon: "text-(--text-ink)",
        defaultIcon: Info,
    },
    success: {
        container: "bg-(--tone-ok-bg) text-(--tone-ok-text)",
        icon: "text-(--tone-ok-text)",
        defaultIcon: CheckCircle2,
    },
};

export function Alert({
    variant = "danger",
    title,
    children,
    icon,
    action,
    onClose,
    className = "",
}: AlertProps) {
    const config = variantStyles[variant];
    const DefaultIconComponent = config.defaultIcon;

    return (
        <div
            role="alert"
            className={`flex items-start gap-3 rounded-2xl p-3 text-xs sm:text-sm font-semibold transition-colors ${config.container} ${className}`}
        >
            <div className={`shrink-0 mt-0.5 ${config.icon}`}>
                {icon !== undefined ? (
                    icon
                ) : (
                    <DefaultIconComponent
                        className="h-4.5 w-4.5"
                        strokeWidth={2.5}
                    />
                )}
            </div>

            <div className="flex-1 min-w-0">
                {title && (
                    <h4 className="mb-0.5 font-bold tracking-tight">{title}</h4>
                )}
                <div className="leading-relaxed wrap-break-word">
                    {children}
                </div>
                {action && (
                    <div className="mt-2 flex items-center gap-2">{action}</div>
                )}
            </div>

            {onClose && (
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Dismiss alert"
                    className="shrink-0 -mr-2 -mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-inherit opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </div>
    );
}

export default Alert;
