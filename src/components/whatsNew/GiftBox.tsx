/** A wrapped present, drawn like the app icon. */

import { shade } from "../../lib/bubby/anchors";
import { SCARF_COLOURS, type ColourId } from "../../lib/personalColours";
import { StickerEdge } from "../ui/stickers/StickerEdge";

const WRAPS: readonly ColourId[] = [
    "lilac",
    "honey",
    "ocean",
    "pine",
    "peony",
];

const BOW = "M32 20C22 5 10 11 19 20ZM32 20C42 5 54 11 45 20Z";

export interface GiftBoxProps {
    /** Picks the wrapping, so neighbours differ. */
    index?: number;
    className?: string;
}

export function GiftBox({ index = 0, className = "h-16 w-16" }: GiftBoxProps) {
    const colour = SCARF_COLOURS[WRAPS[index % WRAPS.length]];
    return (
        <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            className={`shrink-0 overflow-visible ${className}`}
        >
            <StickerEdge width={7}>
                <rect x="11" y="28" width="42" height="29" rx="5" fill={colour} />
                <rect x="8" y="20" width="48" height="13" rx="5" fill={colour} />
                <path d={BOW} fill={colour} />
            </StickerEdge>
            <path d="M11 33h42v3H11Z" fill={shade(colour)} opacity="0.35" />
            <path d="M28 20h8v37h-8Z" fill="white" opacity="0.6" />
            <path
                d={BOW}
                fill="none"
                stroke={shade(colour)}
                strokeWidth="1.5"
                strokeLinejoin="round"
            />
        </svg>
    );
}
