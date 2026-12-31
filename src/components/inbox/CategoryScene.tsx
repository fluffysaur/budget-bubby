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
    shade,
} from "../../lib/bubby/anchors";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import type { Category, HouseholdMember } from "../../types/finance";
import { Bubby } from "../bubby/Bubby";
import { StickerEdge } from "../ui/stickers/StickerEdge";

/** Extra paints for the props, on top of the Bubby art palette. */
const WHITE = "#ffffff";
const CORAL = "#f76b57";
const LEAF = "#4ade80";
const SKY = "#93c5fd";
const LILAC = "#dfc2ff";
const BUTTER = "#ffe999";
const WOOD = "#fdba74";
/** Pale props are tinted, so they stand out from their white edge. */
const CAR = "#cfe3fb";
const CUP = "#fbd3e6";

/** Details beside one Bubby's head that would cross the partner's face. */
const SOLO_PROPS: Record<string, ReactNode> = {
    utensils: (
        <path
            d="m330 330 96-104M356 338l98-86"
            stroke={shade(WOOD, 84)}
            strokeWidth="13"
        />
    ),
    coffee: (
        <path
            className="no-edge"
            d="M412 316c-14-16 14-26 0-44M446 322c-14-16 14-26 0-44"
            stroke={WHITE}
            strokeWidth="13"
        />
    ),
    plane: (
        <>
            <path d="m388 150 104-52-34 112-28-34Z" fill={CAR} />
            <path
                className="no-edge"
                d="m430 176 62-78"
                stroke={shade(CAR)}
                strokeWidth="8"
            />
        </>
    ),
};

/** Worn by each Bubby, rather than shared between them. */
const WORN_PROPS: Record<string, ReactNode> = {
    sparkles: (
        <g transform="translate(0 50) rotate(-6 256 60)">
            <path d="m256 -46 60 112H196Z" fill={PINK} />
            <path
                className="no-edge"
                d="m226 16 34 40"
                stroke={WHITE}
                strokeWidth="10"
            />
            <circle cx="256" cy="-46" r="18" fill={BUTTER} />
        </g>
    ),
};

/** What Bubby holds or sits in, per preset icon. 512 x 512, like Bubby. */
const PROPS: Record<string, ReactNode> = {
    utensils: (
        <>
            <path d="M20 462h472" stroke={shade(WOOD, 88)} strokeWidth="20" />
            <path
                d="M112 330h288c0 78-54 122-106 128h-76c-52-6-106-50-106-128Z"
                fill={CORAL}
            />
            <path d="M150 370h212" stroke={WHITE} strokeWidth="10" />
        </>
    ),
    car: (
        <>
            <path
                d="M34 446v-72c0-28 18-46 46-48h352c28 2 46 20 46 48v72Z"
                fill={CAR}
            />
            <path
                d="M46 396h420M210 366h92"
                stroke={shade(CAR, 80)}
                strokeWidth="10"
            />
            <circle cx="104" cy="366" r="18" fill={COIN} />
            <circle cx="408" cy="366" r="18" fill={COIN} />
            <circle cx="130" cy="446" r="42" fill={FEATHER} />
            <circle cx="382" cy="446" r="42" fill={FEATHER} />
            <circle cx="130" cy="446" r="16" fill={WHITE} />
            <circle cx="382" cy="446" r="16" fill={WHITE} />
        </>
    ),
    "shopping-bag": (
        <>
            <path
                d="M166 344 138 236c-7-32 40-44 50-12l30 120Z"
                fill={BUTTER}
            />
            <path
                d="M160 268l22-10M170 304l22-10"
                stroke={shade(BUTTER)}
                strokeWidth="9"
            />
            <path
                d="M320 346c-10-56 16-98 64-108 14 50-6 92-40 108Z"
                fill={LEAF}
            />
            <path d="M90 338h332l-30 130H120Z" fill={WOOD} />
            <path
                d="M110 382h292M118 424h276M200 350l8 108M312 350l-8 108"
                stroke={shade(WOOD, 84)}
                strokeWidth="9"
            />
            <path d="M80 338h352" stroke={shade(WOOD, 84)} strokeWidth="24" />
        </>
    ),
    sparkles: (
        <g className="no-edge">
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
            <path
                d="M344 366h26c22 0 34 14 34 34s-12 34-34 34h-26"
                stroke={shade(CUP, 88)}
                strokeWidth="18"
            />
            <path
                d="M162 332h188v90c0 34-24 54-54 54h-80c-30 0-54-20-54-54Z"
                fill={CUP}
            />
            <path
                d="M256 440c-30-17-36-34-25-43 9-8 20-2 25 8 5-10 16-16 25-8 11 9 5 26-25 43Z"
                fill={CORAL}
            />
        </>
    ),
    plane: (
        <>
            <path
                d="M208 346v-24h96v24"
                stroke={shade(SKY)}
                strokeWidth="16"
            />
            <rect x="126" y="340" width="260" height="134" rx="28" fill={SKY} />
            <path
                d="M180 340v134M332 340v134"
                stroke={shade(SKY, 82)}
                strokeWidth="13"
            />
            <circle cx="256" cy="406" r="26" fill={BUTTER} />
        </>
    ),
    home: (
        <>
            <path d="M326 350v-40h46v64Z" fill={shade(CORAL, 86)} />
            <path d="M136 384h240v92H136Z" fill={SIGN} />
            <path d="M88 402 256 318l168 84Z" fill={CORAL} />
            <path d="M228 476v-58h56v58Z" fill={WOOD} />
            <path d="M162 416h42v34h-42ZM308 416h42v34h-42Z" fill={SKY} />
        </>
    ),
    wifi: (
        <>
            <rect x="128" y="326" width="256" height="136" rx="22" fill={SKY} />
            <path
                d="M202 384a78 78 0 0 1 108 0M226 410a44 44 0 0 1 60 0"
                stroke={WHITE}
                strokeWidth="13"
            />
            <circle cx="256" cy="436" r="10" fill={WHITE} />
            <path d="M96 464h320" stroke={shade(SKY)} strokeWidth="24" />
        </>
    ),
    "trending-up": (
        <>
            <rect
                x="106"
                y="328"
                width="300"
                height="146"
                rx="26"
                fill={SIGN}
            />
            <path
                d="m148 440 58-40 48 20 88-60M304 356h42v40"
                stroke={shade(LEAF, 86)}
                strokeWidth="20"
            />
        </>
    ),
    "piggy-bank": (
        <>
            <circle cx="238" cy="336" r="32" fill={COIN} />
            <path
                d="M130 396c-20-2-28-18-18-30"
                stroke={shade(PINK, 84)}
                strokeWidth="12"
            />
            <path
                d="M178 448v24M322 448v24"
                stroke={shade(PINK, 84)}
                strokeWidth="30"
            />
            <ellipse cx="250" cy="406" rx="128" ry="66" fill={PINK} />
            <path
                d="M290 356c4-24 24-32 46-28l-8 40Z"
                fill={shade(PINK, 88)}
            />
            <ellipse
                cx="366"
                cy="404"
                rx="26"
                ry="30"
                fill={shade(PINK, 88)}
            />
            <circle cx="320" cy="388" r="9" fill={INK} />
            <path d="M212 362h56" stroke={shade(PINK)} strokeWidth="12" />
        </>
    ),
    heart: (
        <path
            d="M256 476C150 416 112 368 146 334c34-30 88-12 110 26 22-38 76-56 110-26 34 34-4 82-110 142Z"
            fill={CORAL}
        />
    ),
    shield: (
        <g transform="translate(0 22)">
            <path
                fillRule="evenodd"
                d="M256 282c108 0 184 36 184 88s-76 92-184 92-184-40-184-92 76-88 184-88Zm0 58c-52 0-94 10-94 24s42 26 94 26 94-12 94-26-42-24-94-24Z"
                fill={SIGN}
            />
            <path
                className="no-edge"
                d="M106 322l62 24M406 322l-62 24M136 438l52-50M376 438l-52-50"
                stroke={CORAL}
                strokeWidth="34"
                strokeLinecap="butt"
            />
        </g>
    ),
    gift: (
        <>
            <path
                d="M256 354c-20-44-78-54-82-20-2 22 44 26 82 20ZM256 354c20-44 78-54 82-20 2 22-44 26-82 20Z"
                fill={BUTTER}
            />
            <rect x="140" y="376" width="232" height="100" fill={LILAC} />
            <rect
                x="120"
                y="344"
                width="272"
                height="46"
                rx="10"
                fill={shade(LILAC, 90)}
            />
            <path
                d="M256 346v130"
                stroke={BUTTER}
                strokeWidth="32"
                strokeLinecap="butt"
            />
        </>
    ),
    tag: (
        <>
            <path
                d="M196 402c-40-6-62-26-68-60"
                stroke={shade(BUTTER)}
                strokeWidth="10"
            />
            <path
                d="m144 402 72-72h156a22 22 0 0 1 22 22v100a22 22 0 0 1-22 22H216Z"
                fill={BUTTER}
            />
            <circle cx="212" cy="402" r="17" fill={WHITE} />
            <path
                d="M262 384h86M262 422h56"
                stroke={shade(BUTTER)}
                strokeWidth="12"
            />
        </>
    ),
};

const BILL_PROP = (
    <g transform="rotate(-5 256 392)">
        <rect x="106" y="304" width="300" height="176" rx="28" fill={SKY} />
        <path
            className="no-edge"
            d="M106 356h300"
            stroke={shade(SKY, 60)}
            strokeWidth="32"
            strokeLinecap="butt"
        />
        <path d="M146 436h74" stroke={WHITE} strokeWidth="14" />
    </g>
);

const QUESTION = (
    <span className="font-display text-4xl leading-none font-extrabold">?</span>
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
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`absolute aspect-square overflow-visible ${className}`}
        >
            <StickerEdge width={34}>{children}</StickerEdge>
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
                            {settled
                                ? createElement(icon, {
                                      className: "h-8 w-8",
                                      strokeWidth: 2.25,
                                  })
                                : QUESTION}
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
                        className={`absolute left-1/2 flex h-16 w-16 rotate-8 items-center justify-center rounded-2xl bg-white shadow-dock ${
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
