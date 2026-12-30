import React, { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { twMerge } from "tailwind-merge";

export type ButtonVariant =
    "primary" | "secondary" | "butter" | "outline" | "ghost" | "danger";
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
        "bg-(image:--satin-peony) bg-origin-border text-(--text-on-pastel) border border-transparent shadow-satin hover:brightness-105",
    secondary:
        "bg-(--bg-card) text-(--text-ink) border border-(--border-subtle) shadow-slab hover:bg-(--bg-cream)",
    butter: "bg-(--pastel-butter) text-(--text-on-pastel) border border-transparent shadow-slab hover:brightness-105",
    outline:
        "bg-transparent border border-(--border-field) text-(--text-ink) hover:bg-(--bg-cream)",
    ghost: "bg-transparent text-(--text-muted) hover:text-(--text-ink) hover:bg-(--bg-cream) border border-transparent",
    danger: "bg-(--accent-coral) text-(--text-on-accent) border border-transparent shadow-slab hover:bg-(--pastel-coral)",
};

const sizeStyles: Record<ButtonSize, string> = {
    sm: "relative after:absolute after:-inset-2 after:content-[''] px-3.5 py-1.5 text-xs font-bold rounded-full gap-1.5",
    md: "px-4 py-2 text-xs sm:text-sm font-bold rounded-full gap-2",
    lg: "px-5 py-2.5 text-sm sm:text-base font-bold rounded-full gap-2.5",
    "icon-sm":
        "relative after:absolute after:-inset-2.5 after:content-[''] p-1.5 text-xs font-bold rounded-full",
    "icon-md": "min-h-11 min-w-11 p-2 text-sm font-bold rounded-full",
};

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
                    "inline-flex items-center justify-center transition-press cursor-pointer select-none active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none",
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
                    leftIcon && <span className="shrink-0">{leftIcon}</span>
                )}
                {children && <span>{children}</span>}
                {!isLoading && rightIcon && (
                    <span className="shrink-0">{rightIcon}</span>
                )}
            </button>
        );
    },
);

Button.displayName = "Button";
export default Button;
