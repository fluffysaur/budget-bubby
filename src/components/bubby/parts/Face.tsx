/**
 * Bubby face parts, drawn around the face origin (centre between the eyes).
 * Eyes sit at x = ±63, cheeks at ±84, the beak just below.
 */

import type { BeakShape, EyeShape } from "../../../lib/bubby/moods";
import {
    BEAK,
    BLUSH,
    COIN,
    INK,
    PINK,
    shade,
} from "../../../lib/bubby/anchors";

const EYE_X = [-63, 63];

export function Eyes({
    shape,
    compact = false,
    blinkDelay,
}: {
    shape: EyeShape;
    /** Bolder, so the eyes still read at header size. */
    compact?: boolean;
    blinkDelay?: string;
}) {
    const line = {
        fill: "none",
        stroke: INK,
        strokeWidth: compact ? 18 : 15,
        strokeLinecap: "round" as const,
    };
    return (
        <g
            className="bubby-eyes"
            style={blinkDelay ? { animationDelay: blinkDelay } : undefined}
        >
            {EYE_X.map((cx) => {
                switch (shape) {
                    case "arc":
                        return (
                            <path
                                key={cx}
                                d={`M ${cx - 23} -6 Q ${cx} -40 ${cx + 23} -6`}
                                {...line}
                            />
                        );
                    case "droop": {
                        const outer = cx < 0 ? cx - 22 : cx + 22;
                        const inner = cx < 0 ? cx + 18 : cx - 18;
                        return (
                            <g key={cx}>
                                <circle cx={cx} cy="-8" r="11" fill={INK} />
                                <path
                                    d={`M ${outer} -20 L ${inner} -28`}
                                    {...line}
                                    strokeWidth={9}
                                />
                            </g>
                        );
                    }
                    case "sparkle":
                        return (
                            <path
                                key={cx}
                                d={`M ${cx} -40 L ${cx + 7} -21 L ${cx + 26} -14 L ${cx + 7} -7 L ${cx} 12 L ${cx - 7} -7 L ${cx - 26} -14 L ${cx - 7} -21 Z`}
                                fill={INK}
                            />
                        );
                    case "dot":
                    default:
                        return (
                            <g key={cx}>
                                <circle
                                    cx={cx}
                                    cy="-14"
                                    r={compact ? 18 : 15}
                                    fill={INK}
                                />
                                <circle
                                    cx={cx + 5}
                                    cy="-19"
                                    r="4.5"
                                    fill="#ffffff"
                                />
                                <circle
                                    cx={cx - 5}
                                    cy="-9"
                                    r="2"
                                    fill="#fce7f3"
                                    opacity="0.85"
                                />
                            </g>
                        );
                }
            })}
        </g>
    );
}

export function Cheeks() {
    return (
        <g fill={BLUSH}>
            <ellipse cx="-84" cy="26" rx="25" ry="14" />
            <ellipse cx="84" cy="26" rx="25" ry="14" />
        </g>
    );
}

export function Beak({ shape }: { shape: BeakShape }) {
    if (shape === "closed") {
        return (
            <g className="bubby-beak">
                <path
                    d="M -34 9 Q 0 -13 34 9 Q 23 42 0 44 Q -23 42 -34 9 Z"
                    fill={BEAK}
                />
                <path
                    d="M -22 18 Q 0 27 22 18"
                    fill="none"
                    stroke={shade(BEAK)}
                    strokeWidth="5"
                    strokeLinecap="round"
                />
            </g>
        );
    }
    return (
        <g className="bubby-beak">
            <path
                d="M -38 6 Q 0 -20 38 6 Q 32 52 0 56 Q -32 52 -38 6 Z"
                fill={BEAK}
            />
            <path
                d="M -23 14 Q 0 23 23 14 Q 17 42 0 44 Q -17 42 -23 14 Z"
                fill="#9a1b1b"
            />
            <path
                d="M -14 31 Q 0 24 14 31 Q 9 43 0 44 Q -9 43 -14 31 Z"
                fill={PINK}
            />
            {shape === "munch" && (
                <ellipse
                    cx="0"
                    cy="44"
                    rx="17"
                    ry="15"
                    fill={COIN}
                    stroke={shade(COIN)}
                    strokeWidth="4"
                />
            )}
        </g>
    );
}
