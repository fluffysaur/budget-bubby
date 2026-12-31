/**
 * Little snack treats for Bubby's collection (inline SVG, 64x64), drawn like
 * the app icon: white sticker edge, details in a darker tone, no outlines.
 */

import { COIN, INK, PINK, shade } from "../../lib/bubby/anchors";
import { StickerEdge } from "../ui/stickers/StickerEdge";

const FISH = "#8fc0e6";
const TOAST = "#e9b872";
const SPONGE = "#f8d49c";
const DOUGH = "#f5dfc6";

function line(color: string, width = 3) {
    return {
        fill: "none",
        stroke: shade(color),
        strokeWidth: width,
        strokeLinejoin: "round" as const,
        strokeLinecap: "round" as const,
    };
}

function Art({ id }: { id: string }) {
    switch (id) {
        case "fish":
            return (
                <g>
                    <path d="M 45 32 L 58 21 L 58 43 Z" fill={shade(FISH, 88)} />
                    <path
                        d="M 8 32 C 18 16 41 16 50 32 C 41 48 18 48 8 32 Z"
                        fill={FISH}
                    />
                    <path d="M 29 25 q 5 7 0 14" {...line(FISH)} />
                    <circle cx="19" cy="29" r="3" fill={INK} />
                </g>
            );
        case "popsicle":
            return (
                <g>
                    <rect
                        x="28"
                        y="40"
                        width="8"
                        height="18"
                        rx="4"
                        fill="#d9b38c"
                    />
                    <rect
                        x="17"
                        y="7"
                        width="30"
                        height="40"
                        rx="13"
                        fill={PINK}
                    />
                    <path d="M 27 18 L 27 36 M 37 18 L 37 36" {...line(PINK)} />
                </g>
            );
        case "cake":
            return (
                <g>
                    <path d="M 7 47 L 57 47 L 57 30 L 7 38 Z" fill={SPONGE} />
                    <path d="M 7 39 L 57 30 L 34 19 Z" fill="#fbc6df" />
                    <path d="M 8 43 L 56 39" {...line("#fbc6df", 3.5)} />
                    <circle cx="36" cy="17" r="6" fill="#e2463b" />
                </g>
            );
        case "kaya-toast":
            return (
                <g>
                    <rect
                        x="8"
                        y="12"
                        width="48"
                        height="40"
                        rx="12"
                        fill={TOAST}
                    />
                    <rect
                        x="15"
                        y="19"
                        width="34"
                        height="26"
                        rx="7"
                        fill="#fff3d6"
                    />
                    <path
                        d="M 20 32 L 44 32"
                        stroke="#7fb069"
                        strokeWidth="7"
                        strokeLinecap="round"
                    />
                </g>
            );
        case "curry-puff":
            return (
                <g>
                    <path d="M 6 44 C 6 15 58 15 58 44 Z" fill={COIN} />
                    <path
                        d="M 12 40 q 4 -6 8 0 q 4 -6 8 0 q 4 -6 8 0 q 4 -6 8 0 q 4 -6 8 0"
                        {...line(COIN)}
                    />
                </g>
            );
        case "dumpling":
        default:
            return (
                <g>
                    <path
                        d="M 5 44 C 5 37 8 32 12 30 C 12 23 19 20 23 23 C 25 16 34 15 37 21 C 42 17 49 20 49 27 C 55 29 59 36 59 44 C 48 53 16 53 5 44 Z"
                        fill={DOUGH}
                    />
                    <path
                        d="M 12 30 q 5 2 6 9 M 23 23 q 5 4 4 14 M 37 21 q -1 7 1 15 M 49 27 q -5 3 -4 11"
                        {...line(DOUGH)}
                    />
                </g>
            );
    }
}

export function SnackArt({
    id,
    className = "h-8 w-8",
}: {
    id: string;
    className?: string;
}) {
    return (
        <svg
            viewBox="0 0 64 64"
            className={`overflow-visible ${className}`}
            aria-hidden="true"
        >
            <StickerEdge width={8}>
                <Art id={id} />
            </StickerEdge>
        </svg>
    );
}

export default SnackArt;
