/**
 * Bubby effects and mood overlays: glow, hearts, sparkles, dust, a rumbly
 * tummy, tears, and a little "miss you" sign.
 */

import {
    COIN,
    EDGE,
    INK,
    PINK,
    SIGN,
    TEAR,
    shade,
} from "../../../lib/bubby/anchors";

const STAR = "M 0 -22 L 6 -6 L 22 0 L 6 6 L 0 22 L -6 6 L -22 0 L -6 -6 Z";
const HEART = "M 0 8 C -14 -10 -34 4 0 30 C 34 4 14 -10 0 8 Z";

export function GlowRing() {
    return (
        <circle
            className="bubby-glow"
            cx="256"
            cy="310"
            r="200"
            fill="var(--pastel-butter, #ffe999)"
            opacity="0.55"
        />
    );
}

export function Hearts() {
    return (
        <g className="bubby-sparkles">
            {[
                [392, 176, 1],
                [122, 196, 0.8],
            ].map(([x, y, s]) => (
                <path
                    key={x}
                    d={HEART}
                    transform={`translate(${x} ${y}) scale(${s})`}
                    fill={PINK}
                    stroke={EDGE}
                    strokeWidth="14"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                />
            ))}
        </g>
    );
}

export function Sparkles() {
    return (
        <g className="bubby-sparkles">
            {[
                [108, 168, 1, COIN],
                [404, 140, 1.2, "var(--pastel-lilac, #dfc2ff)"],
                [432, 300, 0.8, COIN],
            ].map(([x, y, s, fill]) => (
                <path
                    key={String(x)}
                    d={STAR}
                    transform={`translate(${x} ${y}) scale(${s})`}
                    fill={String(fill)}
                    stroke={EDGE}
                    strokeWidth="12"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                />
            ))}
        </g>
    );
}

export function Dust() {
    return (
        <g className="bubby-dust" fill="#d8d0c7">
            <circle cx="164" cy="446" r="22" />
            <circle cx="346" cy="448" r="20" />
            <circle cx="256" cy="474" r="16" />
        </g>
    );
}

/** Rumbly tummy: little wavy lines beside the belly. */
export function Rumble() {
    const wave = "M 0 0 q 8 -10 16 0 q 8 10 16 0 q 8 -10 16 0";
    return (
        <g
            data-overlay="rumble"
            fill="none"
            stroke="#9b8790"
            strokeWidth="7"
            strokeLinecap="round"
        >
            <path d={wave} transform="translate(184 404) rotate(-12)" />
            <path d={wave} transform="translate(282 412) rotate(10)" />
        </g>
    );
}

/** Tears under the eyes (face coordinates). */
export function Tears({ scale = 1 }: { scale?: number }) {
    const drop = "M 0 0 C -9 13 -9 24 0 26 C 9 24 9 13 0 0 Z";
    return (
        <g data-overlay="tears">
            {[-63, 63].map((x) => (
                <path
                    key={x}
                    d={drop}
                    transform={`translate(${x} 4) scale(${scale})`}
                    fill={TEAR}
                />
            ))}
        </g>
    );
}

/** A little sign held up beside Bubby. */
export function MissYouSign({ compact }: { compact: boolean }) {
    return (
        <g data-overlay="sign">
            <g stroke={EDGE} strokeLinecap="round" strokeLinejoin="round">
                <path d="M 404 456 L 404 352" strokeWidth="28" />
                <rect
                    x="336"
                    y="288"
                    width="138"
                    height="70"
                    rx="14"
                    strokeWidth="22"
                />
            </g>
            <path
                d="M 404 456 L 404 352"
                stroke="#c99563"
                strokeWidth="10"
                strokeLinecap="round"
            />
            <rect
                x="336"
                y="288"
                width="138"
                height="70"
                rx="14"
                fill={SIGN}
                stroke={shade(SIGN, 86)}
                strokeWidth="4"
            />
            <path
                d={HEART}
                transform="translate(360 312) scale(0.65)"
                fill={PINK}
            />
            {!compact && (
                <text
                    x="420"
                    y="331"
                    textAnchor="middle"
                    fontSize="22"
                    fontWeight="800"
                    fill={INK}
                    fontFamily="inherit"
                >
                    miss you
                </text>
            )}
        </g>
    );
}
