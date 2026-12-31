/**
 * Front-facing "gold belly" Piggy Bank artwork. The see-through belly fills
 * with gold coins as the piggy saves, a dropped coin falls into the slot and
 * the piggy does a happy hop. Moods: idle, full, cracked and smashed.
 */

import { useId } from "react";

export type PiggyMood = "idle" | "full" | "cracked" | "smashed";

export interface PiggyArtProps {
    mood?: PiggyMood;
    size?: "sm" | "md" | "lg";
    /** Saved fraction of the target, 0 to 1. Drives the gold belly level. */
    fill?: number;
    /** Incrementing counter that triggers a falling coin + happy hop. */
    dropKey?: number;
    /** Triggers a bigger celebration hop (e.g. when reaching target). */
    bouncing?: boolean;
    className?: string;
}

const SIZE_CLASS: Record<NonNullable<PiggyArtProps["size"]>, string> = {
    sm: "h-16 w-16",
    md: "h-24 w-24",
    lg: "h-36 w-36",
};

/* Fixed in both themes: a pastel sticker with a white edge. Ink is for the
   eyes, nostrils and slot; edges inside the piggy are a deeper pink. */
const INK = "var(--text-on-pastel, #241b20)";
const EDGE = "#ffffff";
const PINK_LINE = "#df86cc";
const GOLD_LINE = "#d9a62e";
const PINK = "var(--pastel-pink, #fcbffa)";
const PINK_LIGHT = "#fde4f7";
const PINK_DEEP = "#f49be6";
const BUTTER = "var(--pastel-butter, #ffe999)";
const GOLD = "#f5c84c";
const BLUSH = "#ff8fb1";

/* Body ellipse: centre (100,112), radii 70x64, so it spans y 48 to 176. */
const BODY = { cx: 100, cy: 112, rx: 70, ry: 64 };
const FILL_BOTTOM = 178;
const FILL_RANGE = 96;
const COIN_RIMS = Array.from({ length: 10 }, (_, i) => 30 + i * 16);
const COIN_FACES = Array.from({ length: 7 }, (_, i) => ({
    x: 40 + i * 20 + (i % 2) * 6,
    dy: 18 + (i % 3) * 12,
}));

/* Zigzag crack down the middle, shared by the cracked line and smash halves. */
const CRACK = "M100 48 L93 74 L107 96 L94 120 L106 144 L99 176";
const LEFT_HALF = `${CRACK} A70 64 0 0 1 100 48 Z`;
const RIGHT_HALF = `${CRACK} A70 64 0 0 0 100 48 Z`;

function Sparkle({ x, y, s }: { x: number; y: number; s: number }) {
    return (
        <path
            transform={`translate(${x} ${y}) scale(${s})`}
            d="M0-10L3-3 10 0 3 3 0 10-3 3-10 0-3-3z"
            fill={BUTTER}
            stroke={EDGE}
            strokeWidth="6"
            strokeLinejoin="round"
            paintOrder="stroke"
        />
    );
}

function ShinyEye({ x, y }: { x: number; y: number }) {
    return (
        <>
            <circle cx={x} cy={y} r="10" fill={INK} />
            <circle cx={x + 3.5} cy={y - 4} r="3.8" fill="#ffffff" />
            <circle cx={x - 3.5} cy={y + 3.5} r="1.6" fill="#ffffff" />
        </>
    );
}

/** The white sticker edge behind the piggy: feet, ears and body in one. */
function PiggyEdge() {
    return (
        <g
            fill={EDGE}
            stroke={EDGE}
            strokeWidth="15"
            strokeLinejoin="round"
            strokeLinecap="round"
        >
            <path d="M164 132c16-2 18 14 6 14-6 0-2-8 4-6" fill="none" />
            <rect x="62" y="160" width="24" height="24" rx="10" />
            <rect x="114" y="160" width="24" height="24" rx="10" />
            <path d="M52 84Q30 20 96 54Z" />
            <path d="M148 84Q170 20 104 54Z" />
            <ellipse {...BODY} />
        </g>
    );
}

interface PiggyBodyProps {
    clipId: string;
    fill: number;
    mood: PiggyMood;
}

/** The whole piggy, drawn in a 200x200 box. */
function PiggyBody({ clipId, fill, mood }: PiggyBodyProps) {
    const level = Math.max(0, Math.min(1, fill));
    const top = FILL_BOTTOM - level * FILL_RANGE;
    const happy = mood === "full";

    return (
        <>
            {/* Curly tail */}
            <path
                d="M164 132c16-2 18 14 6 14-6 0-2-8 4-6"
                fill="none"
                stroke={PINK_LINE}
                strokeWidth="4"
                strokeLinecap="round"
            />

            {/* Feet */}
            <rect
                x="62"
                y="160"
                width="24"
                height="24"
                rx="10"
                fill={PINK_DEEP}
                stroke={PINK_LINE}
                strokeWidth="4"
            />
            <rect
                x="114"
                y="160"
                width="24"
                height="24"
                rx="10"
                fill={PINK_DEEP}
                stroke={PINK_LINE}
                strokeWidth="4"
            />

            {/* Ears: bases tuck inside the head so they read as attached */}
            <path
                d="M52 84Q30 20 96 54Z"
                fill={PINK}
                stroke={PINK_LINE}
                strokeWidth="4"
                strokeLinejoin="round"
            />
            <path
                d="M148 84Q170 20 104 54Z"
                fill={PINK}
                stroke={PINK_LINE}
                strokeWidth="4"
                strokeLinejoin="round"
            />
            <path d="M57 70Q46 36 82 52Z" fill={PINK_DEEP} />
            <path d="M143 70Q154 36 118 52Z" fill={PINK_DEEP} />

            {/* Body, with a gold coin belly clipped inside it */}
            <ellipse {...BODY} fill={PINK_LIGHT} />
            {level > 0 && (
                <g clipPath={`url(#${clipId})`}>
                    <rect
                        x="20"
                        y={top}
                        width="160"
                        height={190 - top}
                        fill={BUTTER}
                    />
                    {COIN_RIMS.map((x) => (
                        <ellipse
                            key={x}
                            cx={x}
                            cy={top}
                            rx="9"
                            ry="5"
                            fill={BUTTER}
                            stroke={GOLD}
                            strokeWidth="2.5"
                        />
                    ))}
                    {COIN_FACES.map((c) => (
                        <circle
                            key={c.x}
                            cx={c.x}
                            cy={top + c.dy}
                            r="5"
                            fill="none"
                            stroke={GOLD}
                            strokeWidth="2"
                        />
                    ))}
                </g>
            )}
            <ellipse
                cx="78"
                cy="72"
                rx="20"
                ry="9"
                transform="rotate(-20 78 72)"
                fill="#ffffff"
                opacity="0.55"
            />
            <ellipse {...BODY} fill="none" stroke={PINK_LINE} strokeWidth="4" />

            {/* Coin slot */}
            <rect x="86" y="52" width="28" height="7" rx="3.5" fill={INK} />

            {/* Eyes */}
            {happy ? (
                <path
                    d="M65 101q9-12 18 0M117 101q9-12 18 0"
                    fill="none"
                    stroke={INK}
                    strokeWidth="5"
                    strokeLinecap="round"
                />
            ) : (
                <>
                    <ShinyEye x={74} y={100} />
                    <ShinyEye x={126} y={100} />
                </>
            )}

            {/* Cheeks */}
            <ellipse
                cx="56"
                cy="122"
                rx="11"
                ry="6.5"
                fill={BLUSH}
                opacity="0.75"
            />
            <ellipse
                cx="144"
                cy="122"
                rx="11"
                ry="6.5"
                fill={BLUSH}
                opacity="0.75"
            />

            {/* Snout */}
            <ellipse
                cx="100"
                cy="124"
                rx="22"
                ry="15"
                fill={PINK_DEEP}
                stroke={PINK_LINE}
                strokeWidth="3.5"
            />
            <ellipse cx="92" cy="124" rx="3.5" ry="5" fill={INK} />
            <ellipse cx="108" cy="124" rx="3.5" ry="5" fill={INK} />

            {/* Mouth */}
            {happy ? (
                <path
                    d="M90 146q10 12 20 0z"
                    fill="#c93a63"
                />
            ) : (
                <path
                    d="M93 146q7 6 14 0"
                    fill="none"
                    stroke={INK}
                    strokeWidth="4"
                    strokeLinecap="round"
                />
            )}

            {happy && (
                <>
                    <Sparkle x={170} y={52} s={1.3} />
                    <Sparkle x={32} y={60} s={0.9} />
                </>
            )}
        </>
    );
}

function CoinSticker() {
    return (
        <svg viewBox="0 0 32 32" className="h-6 w-6">
            <circle
                cx="16"
                cy="16"
                r="12"
                fill={GOLD}
                stroke={EDGE}
                strokeWidth="5"
                paintOrder="stroke"
            />
            <text
                x="16"
                y="20.5"
                textAnchor="middle"
                fontSize="14"
                fontWeight="900"
                fill="#8a5a0b"
            >
                $
            </text>
        </svg>
    );
}

export function PiggyArt({
    mood = "idle",
    size = "md",
    fill,
    dropKey = 0,
    bouncing = false,
    className = "",
}: PiggyArtProps) {
    const uid = useId().replace(/:/g, "");
    const clipId = `piggy-belly-${uid}`;
    const leftId = `piggy-left-${uid}`;
    const rightId = `piggy-right-${uid}`;
    const level = fill ?? (mood === "full" ? 1 : 0);

    const bodyAnim =
        mood === "cracked"
            ? "animate-piggy-crack"
            : bouncing
              ? "animate-piggy-bounce"
              : dropKey > 0
                ? "animate-piggy-hop"
                : "";

    return (
        <div
            className={`relative inline-flex shrink-0 items-center justify-center select-none ${SIZE_CLASS[size]} ${className}`}
            aria-hidden="true"
        >
            {dropKey > 0 && mood !== "smashed" && (
                <span
                    key={`coin-${dropKey}`}
                    className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 animate-coin-drop"
                >
                    <CoinSticker />
                </span>
            )}

            <svg
                key={dropKey > 0 ? `piggy-${dropKey}` : "piggy-base"}
                viewBox="0 0 200 200"
                className={`h-full w-full overflow-visible ${bodyAnim}`}
            >
                <defs>
                    <clipPath id={clipId}>
                        <ellipse {...BODY} />
                    </clipPath>
                    {mood === "smashed" && (
                        <>
                            <clipPath id={leftId}>
                                <path
                                    d={`${LEFT_HALF} M0 0H100V48H0Z M0 176H100V200H0Z`}
                                />
                            </clipPath>
                            <clipPath id={rightId}>
                                <path
                                    d={`${RIGHT_HALF} M100 0H200V48H100Z M100 176H200V200H100Z`}
                                />
                            </clipPath>
                        </>
                    )}
                </defs>

                {mood === "smashed" ? (
                    <>
                        {/* Scattered gold coins */}
                        <circle
                            cx="100"
                            cy="182"
                            r="9"
                            fill={BUTTER}
                            stroke={GOLD_LINE}
                            strokeWidth="2.5"
                        />
                        <circle
                            cx="80"
                            cy="188"
                            r="7"
                            fill={BUTTER}
                            stroke={GOLD_LINE}
                            strokeWidth="2.5"
                        />
                        <circle
                            cx="121"
                            cy="187"
                            r="7.5"
                            fill={BUTTER}
                            stroke={GOLD_LINE}
                            strokeWidth="2.5"
                        />
                        <g
                            className="animate-piggy-left"
                            clipPath={`url(#${leftId})`}
                        >
                            <PiggyBody
                                clipId={clipId}
                                fill={level}
                                mood="idle"
                            />
                            <path
                                d={LEFT_HALF}
                                fill="none"
                                stroke={PINK_LINE}
                                strokeWidth="4"
                                strokeLinejoin="round"
                            />
                        </g>
                        <g
                            className="animate-piggy-right"
                            clipPath={`url(#${rightId})`}
                        >
                            <PiggyBody
                                clipId={clipId}
                                fill={level}
                                mood="idle"
                            />
                            <path
                                d={RIGHT_HALF}
                                fill="none"
                                stroke={PINK_LINE}
                                strokeWidth="4"
                                strokeLinejoin="round"
                            />
                        </g>
                    </>
                ) : (
                    <>
                        <PiggyEdge />
                        <PiggyBody clipId={clipId} fill={level} mood={mood} />
                        {mood === "cracked" && (
                            <path
                                d={CRACK}
                                fill="none"
                                stroke="#a8478f"
                                strokeWidth="4.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        )}
                    </>
                )}
            </svg>
        </div>
    );
}
