/**
 * The picture on a Sort Spend card: Bubby acting out the category, on its
 * colour. Both penguins show when the purchase is Shared. Categories with an
 * icon outside the presets get an icon sticker, and an uncategorised purchase
 * gets a rumbly Bubby with a "?".
 */

import { createElement, type ReactNode } from "react";
import { CreditCard as CreditCardIcon } from "lucide-react";
import { useOptionalBubby } from "../../context/BubbyContext";
import {
    COIN,
    FEATHER,
    INK,
    PINK,
    SIGN,
    scarfFor,
} from "../../lib/bubby/anchors";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import type { Category, HouseholdMember } from "../../types/finance";
import { Bubby } from "../bubby/Bubby";

/** Extra paints for the props, on top of the Bubby art palette. */
const WHITE = "#ffffff";
const CORAL = "#f76b57";
const LEAF = "#4ade80";
const SKY = "#93c5fd";
const LILAC = "#dfc2ff";
const BUTTER = "#ffe999";
const WOOD = "#fdba74";

/** Details beside one Bubby's head that would cross the partner's face. */
const SOLO_PROPS: Record<string, ReactNode> = {
    utensils: <path d="m330 330 96-104M356 338l98-86" strokeWidth="12" />,
    coffee: (
        <path
            d="M412 316c-14-16 14-26 0-44M446 322c-14-16 14-26 0-44"
            strokeWidth="10"
        />
    ),
    plane: (
        <>
            <path
                d="m388 150 104-52-34 112-28-34Z"
                fill={WHITE}
                strokeWidth="10"
            />
            <path d="m430 176 62-78" strokeWidth="10" />
        </>
    ),
};

/** Worn by each Bubby, rather than shared between them. */
const WORN_PROPS: Record<string, ReactNode> = {
    sparkles: (
        <g transform="translate(0 50) rotate(-6 256 60)">
            <path d="m256 -46 60 112H196Z" fill={PINK} />
            <circle cx="256" cy="-46" r="16" fill={BUTTER} />
            <path d="m226 16 34 40" stroke={WHITE} strokeWidth="10" />
        </g>
    ),
};

/** What Bubby holds or sits in, per preset icon. 512 x 512, like Bubby. */
const PROPS: Record<string, ReactNode> = {
    utensils: (
        <>
            <path
                d="M118 336h276c0 74-52 116-100 122h-76c-48-6-100-48-100-122Z"
                fill={CORAL}
            />
            <path d="M150 372h212" stroke={WHITE} strokeWidth="9" />
            <path d="M20 462h472" strokeWidth="16" />
        </>
    ),
    car: (
        <>
            <path
                d="M40 440v-66c0-24 16-40 40-42h352c24 2 40 18 40 42v66Z"
                fill={WHITE}
            />
            <path d="M40 392h432M210 366h92" />
            <circle cx="104" cy="366" r="15" fill={BUTTER} />
            <circle cx="408" cy="366" r="15" fill={BUTTER} />
            <circle cx="130" cy="446" r="38" fill={FEATHER} />
            <circle cx="382" cy="446" r="38" fill={FEATHER} />
            <circle cx="130" cy="446" r="11" fill={WHITE} />
            <circle cx="382" cy="446" r="11" fill={WHITE} />
        </>
    ),
    "shopping-bag": (
        <>
            <path
                d="M168 340 142 236c-6-26 34-36 42-10l28 114Z"
                fill={BUTTER}
            />
            <path d="M160 268l22-10M170 304l22-10" strokeWidth="9" />
            <path
                d="M322 342c-8-50 16-88 58-98 12 44-6 82-36 98Z"
                fill={LEAF}
            />
            <path d="M96 338h320l-28 124H124Z" fill={WOOD} />
            <path
                d="M110 380h292M118 422h276M200 340l8 120M312 340l-8 120"
                strokeWidth="9"
            />
            <path d="M80 338h352" strokeWidth="18" />
        </>
    ),
    sparkles: (
        <g stroke="none">
            <circle cx="60" cy="110" r="13" fill={CORAL} />
            <circle cx="452" cy="90" r="13" fill={LEAF} />
            <rect
                x="60"
                y="216"
                width="24"
                height="24"
                rx="5"
                fill={BUTTER}
                transform="rotate(24 72 228)"
            />
            <rect
                x="436"
                y="226"
                width="24"
                height="24"
                rx="5"
                fill={WHITE}
                transform="rotate(-20 448 238)"
            />
        </g>
    ),
    coffee: (
        <>
            <path d="M344 366h26c22 0 34 14 34 34s-12 34-34 34h-26" />
            <path
                d="M168 338h176v84c0 30-22 48-50 48h-76c-28 0-50-18-50-48Z"
                fill={WHITE}
            />
            <path
                d="M256 436c-26-15-31-30-22-38 8-7 18-2 22 7 4-9 14-14 22-7 9 8 4 23-22 38Z"
                fill={CORAL}
                strokeWidth="8"
            />
        </>
    ),
    plane: (
        <>
            <path d="M208 346v-24h96v24" />
            <rect
                x="132"
                y="346"
                width="248"
                height="122"
                rx="24"
                fill={SKY}
            />
            <path d="M180 348v118M332 348v118" stroke={INK} strokeWidth="11" />
            <circle cx="256" cy="406" r="22" fill={BUTTER} strokeWidth="9" />
        </>
    ),
    home: (
        <>
            <path d="M332 344v-28h34v52" fill={CORAL} />
            <path d="M142 388h228v82H142Z" fill={SIGN} />
            <path d="M98 396 256 324l158 72Z" fill={CORAL} />
            <path d="M232 470v-48h48v48Z" fill={WOOD} strokeWidth="10" />
            <path
                d="M168 418h34v28h-34ZM310 418h34v28h-34Z"
                fill={SKY}
                strokeWidth="8"
            />
        </>
    ),
    wifi: (
        <>
            <rect
                x="134"
                y="332"
                width="244"
                height="126"
                rx="18"
                fill={SKY}
            />
            <path
                d="M202 384a78 78 0 0 1 108 0M226 410a44 44 0 0 1 60 0"
                strokeWidth="12"
            />
            <circle cx="256" cy="434" r="8" fill={INK} stroke="none" />
            <path d="M96 464h320" strokeWidth="22" />
        </>
    ),
    "trending-up": (
        <>
            <rect
                x="112"
                y="334"
                width="288"
                height="134"
                rx="20"
                fill={WHITE}
            />
            <path
                d="m148 440 58-40 48 20 88-60"
                stroke={LEAF}
                strokeWidth="18"
            />
            <path d="M304 356h42v40" stroke={LEAF} strokeWidth="18" />
        </>
    ),
    "piggy-bank": (
        <>
            <circle cx="238" cy="338" r="27" fill={COIN} />
            <path d="M178 448v24M322 448v24" strokeWidth="24" />
            <ellipse cx="250" cy="406" rx="122" ry="60" fill={PINK} />
            <path d="M292 356c4-20 22-28 40-24l-6 34Z" fill={PINK} />
            <ellipse cx="366" cy="404" rx="22" ry="26" fill={PINK} />
            <circle cx="320" cy="388" r="8" fill={INK} stroke="none" />
            <path d="M212 360h56" strokeWidth="11" />
            <path d="M130 396c-20-2-28-18-18-30" strokeWidth="10" />
        </>
    ),
    heart: (
        <path
            d="M256 470C156 412 120 366 152 336c32-28 82-10 104 26 22-36 72-54 104-26 32 30-4 76-104 134Z"
            fill={CORAL}
        />
    ),
    shield: (
        <g transform="translate(0 22)">
            <path
                fillRule="evenodd"
                d="M256 288c104 0 178 34 178 82s-74 86-178 86-178-38-178-86 74-82 178-82Zm0 46c-56 0-100 12-100 30s44 32 100 32 100-14 100-32-44-30-100-30Z"
                fill={WHITE}
            />
            <path
                d="M108 326l62 22M404 326l-62 22M140 434l48-44M372 434l-48-44"
                stroke={CORAL}
                strokeWidth="30"
                strokeLinecap="butt"
            />
        </g>
    ),
    gift: (
        <>
            <path
                d="M256 350c-18-38-70-46-74-16-2 18 40 22 74 16ZM256 350c18-38 70-46 74-16 2 18-40 22-74 16Z"
                fill={BUTTER}
            />
            <rect x="146" y="378" width="220" height="92" fill={LILAC} />
            <rect
                x="126"
                y="346"
                width="260"
                height="40"
                rx="8"
                fill={LILAC}
            />
            <path
                d="M256 352v114"
                stroke={BUTTER}
                strokeWidth="30"
                strokeLinecap="butt"
            />
        </>
    ),
    tag: (
        <>
            <path d="M196 402c-40-6-62-26-68-60" strokeWidth="9" />
            <path
                d="m152 402 66-66h152a18 18 0 0 1 18 18v96a18 18 0 0 1-18 18H218Z"
                fill={BUTTER}
            />
            <circle cx="212" cy="402" r="14" fill={WHITE} strokeWidth="10" />
            <path d="M262 384h86M262 422h56" strokeWidth="11" />
        </>
    ),
};

const BILL_PROP = (
    <>
        <rect
            x="112"
            y="310"
            width="288"
            height="164"
            rx="24"
            fill={SKY}
            transform="rotate(-5 256 392)"
        />
        <path d="m116 366 284-25" strokeWidth="28" strokeLinecap="butt" />
        <path d="m148 440 70-6" />
    </>
);

const QUESTION = (
    <span className="font-display text-4xl leading-none font-black">?</span>
);

/** Softer than the category's own colour, so ink and Bubby stand out on it. */
// eslint-disable-next-line react-refresh/only-export-components
export function sceneColor(category?: Category | null): string | undefined {
    if (!category?.color) return undefined;
    return `color-mix(in srgb, ${category.color} 58%, white)`;
}

export interface CategorySceneProps {
    category?: Category | null;
    /** A card bill payment instead of a purchase. */
    isBill?: boolean;
    /** Paid from a goal: a category isn't needed. */
    isGoal?: boolean;
    payer?: HouseholdMember | null;
    /** Joins the payer when the purchase is Shared. */
    partner?: HouseholdMember | null;
    members: readonly HouseholdMember[];
    children?: ReactNode;
    className?: string;
}

function ScenePenguin({
    member,
    members,
    rumbly,
    worn,
    className,
}: {
    member?: HouseholdMember | null;
    members: readonly HouseholdMember[];
    rumbly: boolean;
    worn?: ReactNode;
    className: string;
}) {
    const bubby = useOptionalBubby();
    const penguin = bubby?.penguins.find((p) => p.member.id === member?.id);
    const index = members.findIndex((m) => m.id === member?.id);
    const scarf =
        penguin?.scarf ??
        (members.length > 1 && index >= 0 ? scarfFor(index) : undefined);
    return (
        <div className={`absolute aspect-square ${className}`}>
            <Bubby
                decorative
                size="lg"
                body={penguin?.body ?? "regular"}
                mood={rumbly ? "rumbly" : "normal"}
                scarf={scarf}
                className="h-full! w-full!"
            />
            {worn && <PropArt className="inset-0">{worn}</PropArt>}
        </div>
    );
}

function PropArt({
    children,
    className,
}: {
    children: ReactNode;
    className: string;
}) {
    return (
        <svg
            viewBox="0 0 512 512"
            fill="none"
            stroke={INK}
            strokeWidth="13"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`absolute aspect-square overflow-visible ${className}`}
        >
            {children}
        </svg>
    );
}

export function CategoryScene({
    category,
    isBill = false,
    isGoal = false,
    payer,
    partner,
    members,
    children,
    className = "",
}: CategorySceneProps) {
    const settled = isBill || isGoal || Boolean(category);
    const icon = isBill
        ? CreditCardIcon
        : getCategoryIconComponent(isGoal ? "piggy-bank" : category?.icon);
    const propId = isGoal ? "piggy-bank" : (category?.icon ?? "");
    const prop = isBill ? BILL_PROP : settled ? PROPS[propId] : undefined;
    const worn = isBill || !settled ? undefined : WORN_PROPS[propId];
    const two = Boolean(partner) && !isBill;
    const color = isBill || isGoal ? undefined : sceneColor(category);
    return (
        <div
            className={`relative overflow-hidden text-(--text-on-pastel) ${
                isBill || isGoal
                    ? "bg-(--pastel-lilac)"
                    : "bg-(--pastel-butter)"
            } ${className}`}
            style={color ? { backgroundColor: color } : undefined}
        >
            <div aria-hidden="true">
                <div className="absolute -inset-5 grid -rotate-10 grid-cols-5 place-items-center opacity-15">
                    {Array.from({ length: 30 }, (_, i) => (
                        <span key={i}>
                            {settled ? (
                                createElement(icon, {
                                    className: "h-8 w-8",
                                    strokeWidth: 2.25,
                                })
                            ) : (
                                QUESTION
                            )}
                        </span>
                    ))}
                </div>
                <ScenePenguin
                    member={payer}
                    members={members}
                    rumbly={!settled}
                    worn={worn}
                    className={
                        two
                            ? "-bottom-2 left-[34%] h-[80%] max-h-50 -translate-x-1/2"
                            : "-bottom-2 left-1/2 h-[96%] max-h-60 -translate-x-1/2"
                    }
                />
                {two && (
                    <ScenePenguin
                        member={partner}
                        members={members}
                        rumbly={!settled}
                        worn={worn}
                        className="-bottom-2 left-[66%] h-[80%] max-h-50 -translate-x-1/2"
                    />
                )}
                {prop ? (
                    <PropArt
                        className={`-bottom-2 left-1/2 -translate-x-1/2 ${
                            two ? "h-[80%] max-h-50" : "h-[96%] max-h-60"
                        }`}
                    >
                        {!two && SOLO_PROPS[propId]}
                        {prop}
                    </PropArt>
                ) : (
                    <span
                        className={`absolute left-1/2 flex h-16 w-16 rotate-8 items-center justify-center rounded-2xl border-2 border-(--border-ink) bg-white shadow-cute-sm ${
                            two
                                ? "bottom-1 -translate-x-1/2"
                                : "bottom-[14%] ml-13"
                        }`}
                    >
                        {settled
                            ? createElement(icon, {
                                  className: "h-8 w-8",
                                  strokeWidth: 2.25,
                              })
                            : QUESTION}
                    </span>
                )}
            </div>
            {children}
        </div>
    );
}

export default CategoryScene;
