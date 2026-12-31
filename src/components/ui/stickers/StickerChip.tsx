/**
 * StickerChip - a category's sticker on a soft wash of its own colour. Use it
 * wherever a category is named; menus, alerts and settings use a bare
 * `StickerIcon`.
 */

import type { LucideIcon } from "lucide-react";
import { stickerWash } from "../../../lib/stickerWash";
import { StickerIcon } from "./StickerIcon";

export interface StickerChipProps {
    icon: LucideIcon;
    /** The category's colour. Without one the chip has no wash. */
    tint?: string;
    /** Chip size: `h-7 w-7` in cards and pickers, `h-10 w-10` in rows. */
    className?: string;
    iconClassName?: string;
    "data-testid"?: string;
}

export function StickerChip({
    icon,
    tint,
    className = "h-10 w-10",
    iconClassName,
    "data-testid": dataTestId,
}: StickerChipProps) {
    return (
        <span
            aria-hidden="true"
            data-testid={dataTestId}
            className={`flex shrink-0 items-center justify-center rounded-xl ${className}`}
            style={stickerWash(tint)}
        >
            <StickerIcon icon={icon} tint={tint} className={iconClassName} />
        </span>
    );
}
