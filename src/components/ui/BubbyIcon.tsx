import React from "react";
import {
    BEAK,
    BLUSH,
    EDGE,
    FEATHER,
    INK,
    PINK,
} from "../../lib/bubby/anchors";

export interface BubbyIconProps {
    className?: string;
}

/** Feather tuft, body and both flippers: the outline the white edge follows. */
const SILHOUETTE = (
    <>
        <path d="M 254 118 C 242 84 216 76 214 92 C 212 104 230 114 244 124 Z" />
        <path d="M 258 118 C 268 78 300 72 300 90 C 300 104 282 114 266 124 Z" />
        <path d="M 106 540 C 104 436 118 368 128 316 C 134 282 130 242 144 198 C 164 134 206 112 260 112 C 314 112 356 134 376 198 C 390 242 386 282 392 316 C 402 368 416 436 414 540 Z" />
        <path d="M 138 286 C 100 248 54 216 50 244 C 46 276 74 344 130 378 Z" />
        <path d="M 386 334 C 432 362 464 406 452 430 C 442 450 408 438 384 416 Z" />
    </>
);

/**
 * Budget Bubby logo: Bubby waving, peeking up from the bottom edge. Same
 * drawing as the app icon (public/icon.svg), without the coin.
 */
export const BubbyIcon: React.FC<BubbyIconProps> = ({
    className = "h-7 w-7",
}) => {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="28 56 448 456"
            className={className}
            aria-hidden="true"
        >
            <g
                fill={EDGE}
                stroke={EDGE}
                strokeWidth="32"
                strokeLinejoin="round"
            >
                {SILHOUETTE}
            </g>
            <g fill={FEATHER}>{SILHOUETTE}</g>
            <ellipse
                cx="192"
                cy="152"
                rx="19"
                ry="8.5"
                transform="rotate(-28 192 152)"
                fill="#ffffff"
                opacity="0.85"
            />
            <path
                d="M 260 258 C 246 190 160 180 150 256 C 142 312 174 342 168 368 C 158 412 146 462 146 540 L 374 540 C 374 462 362 412 352 368 C 346 342 378 312 370 256 C 360 180 274 190 260 258 Z"
                fill="#ffffff"
            />
            <ellipse cx="177" cy="300" rx="25" ry="14" fill={BLUSH} />
            <ellipse cx="343" cy="300" rx="25" ry="14" fill={BLUSH} />
            <path
                d="M 174 268 Q 197 234 220 268 M 300 268 Q 323 234 346 268"
                fill="none"
                stroke={INK}
                strokeWidth="15"
                strokeLinecap="round"
            />
            <path
                d="M 222 280 Q 260 254 298 280 Q 292 326 260 330 Q 228 326 222 280 Z"
                fill={BEAK}
            />
            <path
                d="M 238 288 Q 260 297 282 288 Q 276 315 260 317 Q 244 315 238 288 Z"
                fill="#9a1b1b"
            />
            <path
                d="M 247 305 Q 260 298 273 305 Q 268 316 260 317 Q 252 316 247 305 Z"
                fill={PINK}
            />
        </svg>
    );
};
