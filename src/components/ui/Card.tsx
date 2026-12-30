import React from "react";

export type CardVariant =
    | "white"
    | "cream"
    | "lilac"
    | "butter"
    | "butter-bold"
    | "blush"
    | "mint"
    | "coral";
export type CardElevation = "tactile" | "sm" | "flat" | "subtle";
export type CardPadding = "none" | "sm" | "md" | "lg";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    variant?: CardVariant;
    elevation?: CardElevation;
    padding?: CardPadding;
    interactive?: boolean;
    children?: React.ReactNode;
}

const variantBgMap: Record<CardVariant, string> = {
    white: "bg-(--bg-card)",
    cream: "bg-(--bg-cream)",
    lilac: "bg-(--pastel-lilac-light)",
    butter: "bg-(--pastel-butter-light)",
    "butter-bold": "bg-(--pastel-butter) text-(--text-on-pastel)",
    blush: "bg-(--pastel-pink-light)",
    mint: "bg-(--pastel-mint-light)",
    coral: "bg-(--pastel-coral-light)",
};

const paddingMap: Record<CardPadding, string> = {
    none: "p-0",
    sm: "p-3",
    md: "p-4 sm:p-5",
    lg: "p-6 sm:p-7",
};

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
    (
        {
            variant = "white",
            elevation = "tactile",
            padding = "md",
            interactive = false,
            className = "",
            children,
            ...props
        },
        ref,
    ) => {
        // Raised slabs have no edge in light mode and a hairline in dark
        const isRaised = elevation === "tactile" || elevation === "sm";
        const borderAndShadow = isRaised
            ? "border border-(--border-slab) shadow-slab"
            : "border border-(--border-subtle)";

        const interactiveStyles = interactive
            ? "cursor-pointer transition-press hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99]"
            : "";

        return (
            <div
                ref={ref}
                className={`rounded-[22px] ${variantBgMap[variant]} ${borderAndShadow} ${paddingMap[padding]} ${interactiveStyles} ${className}`}
                {...props}
            >
                {children}
            </div>
        );
    },
);

Card.displayName = "Card";
export default Card;
