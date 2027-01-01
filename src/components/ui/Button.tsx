import React, { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { twMerge } from "tailwind-merge";

/**
 * `primary` is the main action, `secondary` a neutral one, `danger` deletes.
 * `ghost` has no fill: icon buttons in rows and quiet text actions.
 */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
/** `lg` is full width, `md` for form footers and pairs, `sm` inline. */
export type ButtonSize = "sm" | "md" | "lg" | "icon-sm" | "icon-md";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    isLoading?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
    primary:
        "bg-(--button-main) text-(--button-main-ink) hover:brightness-105",
    secondary:
        "bg-(--control) text-(--text-ink) hover:brightness-97 dark:hover:brightness-115",
    ghost: "bg-transparent text-(--text-muted) hover:bg-(--control) hover:text-(--text-ink)",
    danger: "bg-(--button-danger) text-(--button-danger-ink) hover:brightness-97 dark:hover:brightness-115",
};

// Minimum heights only, so buttons grow when large phone text wraps
const sizeStyles: Record<ButtonSize, string> = {
    sm: "relative after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-[''] min-h-10 px-4 py-1.5 text-sm gap-1.5",
    md: "min-h-12 px-5 py-1.5 text-[0.9375rem] gap-2 md:min-h-10 md:text-sm",
    lg: "min-h-13 px-5 py-1.5 text-base gap-2 md:min-h-10 md:text-sm",
    "icon-sm":
        "relative after:absolute after:-inset-1 after:content-[''] min-h-9 min-w-9 p-1.5 text-sm",
    "icon-md": "min-h-11 min-w-11 p-2 text-sm",
};

const ICON_CLASS = "shrink-0 [&>svg]:h-4 [&>svg]:w-4";

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    (
        {
            children,
            variant = "primary",
            size = "md",
            isLoading = false,
            leftIcon,
            rightIcon,
            className = "",
            disabled,
            type = "button",
            ...props
        },
        ref,
    ) => {
        const isDisabled = disabled || isLoading;

        return (
            <button
                ref={ref}
                type={type}
                disabled={isDisabled}
                className={twMerge(
                    "inline-flex items-center justify-center rounded-full font-bold leading-tight transition-press cursor-pointer select-none active:scale-[0.95] disabled:opacity-50 disabled:pointer-events-none",
                    variantStyles[variant],
                    sizeStyles[size],
                    className,
                )}
                {...props}
            >
                {isLoading ? (
                    <span className="shrink-0 flex items-center justify-center w-4 h-4">
                        <Loader2 className="h-4 w-4 animate-spin" />
                    </span>
                ) : (
                    leftIcon && <span className={ICON_CLASS}>{leftIcon}</span>
                )}
                {children && (
                    <span className="min-w-0 text-balance">{children}</span>
                )}
                {!isLoading && rightIcon && (
                    <span className={ICON_CLASS}>{rightIcon}</span>
                )}
            </button>
        );
    },
);

Button.displayName = "Button";
export default Button;
